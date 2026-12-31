"""Seeds a realistic 400 prompt sample library into a THROWAWAY server. Usage: python tests/cleanup/seed_sample.py <db path> <base url>
Test only: it back-dates rows straight in the database, so never point it at a real library."""
import json, random, sqlite3, sys, urllib.request

db, base = sys.argv[1], sys.argv[2].rstrip('/')
assert 'clphome' in db or 'pl-' in db, 'refusing: not a throwaway database path'
rnd = random.Random(7)
WORDS = ('river stone market budget client invoice launch roadmap hiring offer tone audience headline summary draft review bug query schema '
         'refactor payload latency invoice pricing churn funnel landing pitch outline lesson quiz syllabus recipe itinerary budget workout habit '
         'journal reflection negotiation contract policy compliance risk forecast metric dashboard survey interview persona story chapter villain '
         'poem lyric slogan caption thread newsletter podcast script transcript translate polish shorten expand formal casual friendly firm '
         'python sql javascript regex docker deploy test mock cache index backup migrate security audit').split()
THEMES = {
    'Email': 'Write an email to {x} about {y}, keep it {z} and end with a clear next step',
    'Code': 'Review this {x} code for bugs, explain the {y} problem and suggest a {z} fix',
    'Marketing': 'Draft a {x} campaign for {y} with a {z} tone and three headline options',
    'Research': 'Summarise the main findings on {x}, compare {y} and {z} and list open questions',
    'Teaching': 'Create a lesson plan on {x} with a {y} quiz and a {z} exercise for beginners',
    'Writing': 'Rewrite this {x} so it sounds {y}, cut the {z} parts and keep the meaning',
}
def post(path, body):
    r = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method='POST')
    return json.load(urllib.request.urlopen(r))
def fresh(theme):
    x, y, z = rnd.sample(WORDS, 3)
    pad = ' '.join(rnd.sample(WORDS, 14))
    return THEMES[theme].format(x=x, y=y, z=z) + '. Context: ' + pad
made = []
def add(title, content, cats=None, **kw):
    if 'tags' not in kw and rnd.random() < 0.45: kw['tags'] = rnd.sample(['work', 'weekly', 'client', 'draft', 'template', 'ideas'], 2)
    if 'description' not in kw and rnd.random() < 0.35: kw['description'] = 'Saved for ' + title.lower()
    p = post('/api/prompts', {'title': title, 'content': content, 'categories': cats or [], **kw})
    made.append(p['id']); return p['id']
themes = list(THEMES)
good = []
for i in range(310):                                  # good prompts, 40 percent uncategorised
    t = rnd.choice(themes)
    good.append(add(f'{t} prompt {i}', fresh(t), None if i % 5 < 2 else [t]))
exact_ids = []
for s in range(14):                                   # 14 sets of 2 or 3 identical copies
    t = rnd.choice(themes); text = fresh(t)
    for k in range(rnd.choice([2, 3])):
        exact_ids.append(add(f'Saved {t} {s}' + (' copy' if k else ''), text, [t]))
for s in range(12):                                   # 12 near copies
    t = rnd.choice(themes); text = fresh(t)
    good.append(add(f'{t} base {s}', text, [t])); good.append(add(f'{t} base {s} v2', text + ' Please be brief.', [t]))
unfinished = [add('Untitled' if i % 2 else f'Idea {i}', rnd.choice(['hi', 'todo', 'test this', 'x', ''])[:25] or 'tbd') for i in range(28)]
fav = rnd.sample(good, 15)
for pid in fav: post(f'/api/prompts/{pid}/favorite', {})
c = sqlite3.connect(db)
def q(sql, args=()): c.execute(sql, args)
q("UPDATE prompts SET created_at='2026-12-20 09:00:00', updated_at='2026-12-20 09:00:00'")            # most are recent saves
old = rnd.sample([i for i in good if i not in fav], 130)
for pid in old[:75]: q("UPDATE prompts SET created_at='2026-01-10 09:00:00', use_count=0, last_used=NULL WHERE id=?", (pid,))  # never used, old
for pid in old[75:105]: q("UPDATE prompts SET created_at='2026-01-10 09:00:00', use_count=3, last_used='2026-03-01 10:00:00' WHERE id=?", (pid,))  # dormant
for pid in [i for i in good if i not in old][:80]: q("UPDATE prompts SET use_count=5, last_used='2026-12-18 10:00:00' WHERE id=?", (pid,))
for pid in exact_ids + unfinished: q("UPDATE prompts SET created_at='2026-03-01 09:00:00', updated_at='2026-03-01 09:00:00' WHERE id=?", (pid,))
for pid in old: q("UPDATE prompts SET updated_at=created_at WHERE id=?", (pid,))
c.commit(); c.close()
print(len(made), 'prompts seeded')
