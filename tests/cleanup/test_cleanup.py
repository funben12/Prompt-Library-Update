"""Checks clean-up scan, delete, bin and restore against a throwaway database. Run: python tests/cleanup/test_cleanup.py"""
import os, sys, tempfile, time

HOME = tempfile.mkdtemp(prefix='pl-cleanup-')
os.environ['HOME'] = HOME
os.environ['USERPROFILE'] = HOME
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
import app as A

assert A.DATABASE.startswith(HOME), 'refusing to run against a real library'
A.init_db()
c = A.app.test_client()
fails = []

def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok:
        fails.append(name)

def post(path, body=None):
    r = c.post(path, json=body or {})
    return r.status_code, r.get_json()

def mk(title, content, **kw):
    _, p = post('/api/prompts', {'title': title, 'content': content, **kw})
    return p['id']

def sql(q, args=()):
    conn = A.get_db(); conn.execute(q, args); conn.commit(); conn.close()

long_text = 'Write a friendly follow up email to [[name]] about the [[topic]] meeting we had last week and next steps'
a = mk('Follow up', long_text)
b = mk('Follow up copy', long_text.upper())                      # exact copy after tidying case
n1 = mk('Follow up v2', long_text + ' please')                   # near copy
other = mk('Different', 'Summarise this article into five bullet points for a busy reader on the go')
empty = mk('Untitled', 'hi')
old = mk('Old idea', 'Brainstorm ten product names for a coffee brand with a playful tone and short words')
fav = mk('Favourite short', 'x')
post(f'/api/prompts/{fav}/favorite')
locked = mk('Locked short', 'y')
A.set_setting(A.LOCKED_PROMPTS_KEY, '[%d]' % locked)
sql("UPDATE prompts SET created_at='2020-01-01 00:00:00' WHERE id=?", (old,))
sql("UPDATE prompts SET created_at='2020-01-01 00:00:00', last_used='2020-02-01 00:00:00', use_count=3 WHERE id=?", (other,))

code, scan = c.get('/api/cleanup/scan').status_code, c.get('/api/cleanup/scan').get_json()
g = {x['key']: x for x in scan['groups']}
check('scan ok', code == 200 and scan['total'] == 8)
check('exact copies found', [sorted([a, b])] == g['exact']['clusters'])
check('near copy found, not repeated in exact', any(n1 in cl for cl in g['near']['clusters']))
check('never used found', old in g['unused']['ids'] and other not in g['unused']['ids'])
check('dormant found', g['dormant']['ids'] == [other])
check('unfinished found', empty in g['unfinished']['ids'])
check('favourite flagged', scan['prompts'][str(fav)]['favourite'] is True)
check('locked flagged', scan['prompts'][str(locked)]['locked'] is True)

# delete: favourites and locked are skipped, rest is binned
code, res = post('/api/cleanup/delete', {'ids': [b, empty, fav, locked]})
check('delete ok', code == 200 and sorted(res['deleted']) == sorted([b, empty]))
check('favourite skipped', res['skipped_favourite'] == [fav])
check('locked skipped', res['skipped_locked'] == [locked])
check('rows are gone', c.get(f'/api/prompts/{b}').status_code == 404)
check('bin lists them', {i['id'] for i in c.get('/api/cleanup/trash').get_json()['items']} == {b, empty})

# restore by batch brings back the exact row
code, res = post('/api/cleanup/restore', {'batch': res['batch']})
check('restore ok', code == 200 and sorted(res['restored']) == sorted([b, empty]))
r = c.get(f'/api/prompts/{b}')
check('restored with original id and text', r.status_code == 200 and r.get_json()['title'] == 'Follow up copy')
check('bin now empty', c.get('/api/cleanup/trash').get_json()['items'] == [])

# ordinary single and bulk delete also land in the bin, with versions
c.put(f'/api/prompts/{a}', json={'content': long_text + ' v2'})
c.delete(f'/api/prompts/{a}')
c.delete('/api/prompts/bulk', json={'ids': [old, other]})
ids = {i['id'] for i in c.get('/api/cleanup/trash').get_json()['items']}
check('single and bulk deletes are recoverable', ids == {a, old, other})
code, res = post('/api/cleanup/restore', {'ids': [a]})
conn = A.get_db()
nv = conn.execute('SELECT COUNT(*) FROM prompt_versions WHERE prompt_id=?', (a,)).fetchone()[0]
conn.close()
check('restore keeps saved versions', res['restored'] == [a] and nv >= 1)
check('restore of folder-less prompt ok', c.get(f'/api/prompts/{a}').status_code == 200)

# one-click suggestions: best copy stays, favourites and locked are never offered
fresh_text = 'Draft a launch email to [[client]] about the pricing change, keep it warm and short, add a clear next step and a deadline'
s1 = mk('Launch email', fresh_text); s2 = mk('Launch email copy', fresh_text); s3 = mk('Launch email copy 2', fresh_text)
post(f'/api/prompts/{s1}/use'); post(f'/api/prompts/{s1}/use')
code_p = mk('Python helper', 'Review this python function for bugs and suggest a cleaner refactor with tests for each edge case')
scan = c.get('/api/cleanup/scan').get_json()
safe = {x['id']: x for x in scan['safe']}
check('extra copies suggested, most used copy stays', s2 in safe and s3 in safe and s1 not in safe and safe[s2]['ref'] == s1)
check('favourite and locked never suggested', fav not in safe and locked not in safe and fav not in {x['id'] for x in scan['review']})
check('unfinished is a safe suggestion', any(x['kind'] == 'unfinished' for x in scan['safe']))
sug = {x['id']: x for x in scan['sort']}
check('keyword category suggestion without AI', code_p in sug and sug[code_p]['category'] == 'Code')
check('uncategorised only', all(c.get(f"/api/prompts/{i}").get_json()['categories'] == [] for i in sug))
code, res = post('/api/cleanup/categorise', {'assignments': [{'id': code_p, 'categories': ['Code']}]})
check('categorise applies', code == 200 and res['applied'] == [{'id': code_p, 'before': []}] and c.get(f'/api/prompts/{code_p}').get_json()['categories'] == ['Code'])
code, res2 = post('/api/cleanup/categorise', {'assignments': [{'id': code_p, 'categories': ['Other']}]})
check('already categorised prompts are left alone', res2['applied'] == [])
post('/api/cleanup/categorise', {'only_empty': False, 'assignments': [{'id': code_p, 'categories': []}]})
check('categorise undo', c.get(f'/api/prompts/{code_p}').get_json()['categories'] == [])

# tags, descriptions and old prompts (same rules as the Library Organizer), generic apply with undo
tg_a = mk('Tagged one', 'Draft a weekly status update for the project team with progress, risks and next steps in short bullets', tags=['weekly'])
tg_b = mk('Untagged similar', 'Draft a weekly status update for the project team with progress, risks and next steps in short bullet points', categories=['Reports'])
sql("UPDATE prompts SET updated_at='2020-01-01 00:00:00' WHERE id=?", (tg_b,))
scan = c.get('/api/cleanup/scan').get_json()
tags = {x['id']: x for x in scan['tags']}
descs = {x['id']: x for x in scan['desc']}
stale = {x['id']: x for x in scan['stale']}
check('tag suggestion from the most similar tagged prompt', tg_b in tags and tags[tg_b]['value'] == 'weekly')
check('description suggestion is the first sentence', tg_b in descs and descs[tg_b]['value'].startswith('Draft a weekly status'))
check('old prompt listed as stale, recent ones are not', tg_b in stale and tg_a not in stale)
code, res = post('/api/cleanup/apply', {'field': 'tags', 'assignments': [{'id': tg_b, 'value': ['weekly']}]})
check('apply tags', code == 200 and res['applied'] == [{'id': tg_b, 'before': []}] and c.get(f'/api/prompts/{tg_b}').get_json()['tags'] == ['weekly'])
code, res = post('/api/cleanup/apply', {'field': 'description', 'assignments': [{'id': tg_b, 'value': 'Weekly update'}]})
check('apply description', c.get(f'/api/prompts/{tg_b}').get_json()['description'] == 'Weekly update')
code, res = post('/api/cleanup/apply', {'field': 'description', 'assignments': [{'id': tg_b, 'value': 'Other'}]})
check('description left alone when already set', res['applied'] == [])
code, res = post('/api/cleanup/apply', {'field': 'updated_at', 'only_empty': False, 'assignments': [{'id': tg_b, 'value': 'now'}]})
check('mark reviewed touches updated_at', res['applied'][0]['before'] == '2020-01-01 00:00:00' and tg_b not in {x['id'] for x in c.get('/api/cleanup/scan').get_json()['stale']})
post('/api/cleanup/apply', {'field': 'updated_at', 'only_empty': False, 'assignments': [{'id': tg_b, 'value': res['applied'][0]['before']}]})
check('mark reviewed undo', tg_b in {x['id'] for x in c.get('/api/cleanup/scan').get_json()['stale']})
code, res = post('/api/cleanup/apply', {'field': 'bogus', 'assignments': []})
check('unknown field refused', code == 400)

# empty the bin
r = c.delete('/api/cleanup/trash', json={})
check('empty bin', c.get('/api/cleanup/trash').get_json()['items'] == [])

# speed with a big library
conn = A.get_db()
for i in range(3000):
    conn.execute('INSERT INTO prompts (title, content) VALUES (?, ?)', (f'P{i}', f'Prompt number {i} about topic {i % 97} with some words {i * 7} filler text to make it longer than twenty five characters'))
conn.commit(); conn.close()
t = time.time(); r = c.get('/api/cleanup/scan'); dt = time.time() - t
check('3000 prompt scan under 8s (%.1fs)' % dt, r.status_code == 200 and dt < 8)

print('\n%d failed' % len(fails) if fails else '\nall passed')
sys.exit(1 if fails else 0)
