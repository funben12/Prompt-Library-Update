# Automatic backup: due logic, change check, retention, restore from an automatic snapshot, bad folders.
#   python -m unittest discover tests/auto-backup
# Needs the app's own requirements. Runs against a throwaway HOME, never your real library.
import json
import os
import sqlite3
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HOME = tempfile.mkdtemp(prefix='plauto-')
os.environ.update(HOME=HOME, USERPROFILE=HOME, APPDATA=HOME)
sys.path.insert(0, ROOT)
os.chdir(ROOT)
import app as plapp  # noqa: E402

plapp.init_db()
client = plapp.app.test_client()
BACKUPS = plapp._default_backup_dir()


def add_prompt(title):
    r = client.post('/api/prompts', json={'title': title, 'content': 'body of ' + title})
    assert r.status_code == 200, r.data
    return r.get_json()['id']


def titles():
    conn = sqlite3.connect(plapp.DATABASE)
    try:
        return sorted(r[0] for r in conn.execute('SELECT title FROM prompts'))
    finally:
        conn.close()


def autos():
    return sorted(f for f in os.listdir(BACKUPS) if plapp._AUTO_BACKUP_RE.match(f))


def reset_status(**kw):
    plapp._auto_backup_save_status(kw)


class AutoBackup(unittest.TestCase):
    def setUp(self):
        client.post('/api/backup/auto', json={'folder': '', 'enabled': True, 'every_hours': 24, 'keep': 10})
        for f in os.listdir(BACKUPS) if os.path.isdir(BACKUPS) else []:
            os.remove(os.path.join(BACKUPS, f))
        reset_status()
        conn = sqlite3.connect(plapp.DATABASE)
        conn.execute('DELETE FROM prompts')
        conn.commit()
        conn.close()

    def test_defaults_on_daily_keep_ten(self):
        cfg = client.get('/api/backup/auto').get_json()['config']
        self.assertEqual(cfg, {'enabled': True, 'every_hours': 24, 'keep': 10})

    def test_first_run_makes_one_checked_snapshot(self):
        add_prompt('one')
        st = plapp.run_auto_backup()
        self.assertEqual(st['error'], '')
        self.assertEqual(len(autos()), 1)
        self.assertEqual(plapp._snapshot_problem(os.path.join(BACKUPS, autos()[0])), '')
        self.assertFalse([f for f in os.listdir(BACKUPS) if f.endswith('.tmp')])

    def test_not_due_makes_nothing(self):
        add_prompt('one')
        plapp.run_auto_backup()
        plapp.run_auto_backup()
        self.assertEqual(len(autos()), 1)

    def test_due_but_unchanged_skips_then_changed_backs_up(self):
        add_prompt('one')
        plapp.run_auto_backup()
        real = time.time()
        with mock.patch.object(plapp.time, 'time', return_value=real + 2 * 86400):
            plapp.run_auto_backup()
            self.assertEqual(len(autos()), 1, 'unchanged library must not add a copy')
            self.assertTrue(plapp._auto_backup_status().get('last_check_at'))
        time.sleep(1.1)
        add_prompt('two')
        with mock.patch.object(plapp.time, 'time', return_value=real + 4 * 86400):
            plapp.run_auto_backup()
        self.assertEqual(len(autos()), 2)

    def test_switched_off_does_nothing_but_run_now_still_works(self):
        add_prompt('one')
        client.post('/api/backup/auto', json={'enabled': False})
        plapp.run_auto_backup()
        self.assertEqual(len(autos()), 0)
        r = client.post('/api/backup/auto/run')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(autos()), 1)

    def test_retention_prunes_only_automatic_files(self):
        add_prompt('one')
        client.post('/api/backup/auto', json={'keep': 3})
        os.makedirs(BACKUPS, exist_ok=True)
        keep_me = ['PromptLibrary_20240101_000000.db', 'PromptLibrary_pre-restore_20240101_000000.db', 'my own copy.db']
        for f in keep_me:
            sqlite3.connect(os.path.join(BACKUPS, f)).close()
        for i in range(6):
            sqlite3.connect(os.path.join(BACKUPS, f'PromptLibrary_auto_2024010{i + 1}_000000.db')).close()
        plapp.run_auto_backup(force=True)
        names = autos()
        self.assertEqual(len(names), 3)
        self.assertIn('PromptLibrary_auto_20240106_000000.db', names)
        self.assertNotIn('PromptLibrary_auto_20240101_000000.db', names)
        for f in keep_me:
            self.assertTrue(os.path.exists(os.path.join(BACKUPS, f)), f + ' must survive')

    def test_list_marks_kinds(self):
        add_prompt('one')
        client.post('/api/backup')
        plapp.run_auto_backup(force=True)
        kinds = {r['filename']: r['kind'] for r in client.get('/api/backup').get_json()}
        self.assertEqual(sorted(set(kinds.values())), ['auto', 'manual'])

    def test_restore_from_automatic_snapshot(self):
        add_prompt('keep me')
        plapp.run_auto_backup(force=True)
        name = autos()[0]
        add_prompt('added later')
        self.assertEqual(titles(), ['added later', 'keep me'])
        r = client.post(f'/api/backup/{name}/restore')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(titles(), ['keep me'])
        self.assertTrue(os.path.exists(os.path.join(BACKUPS, r.get_json()['safety_backup'])))
        self.assertEqual(client.get('/api/prompts').status_code, 200)

    def test_damaged_snapshot_is_refused_and_library_untouched(self):
        add_prompt('safe')
        os.makedirs(BACKUPS, exist_ok=True)
        bad = 'PromptLibrary_auto_20240101_000000.db'
        with open(os.path.join(BACKUPS, bad), 'wb') as fh:
            fh.write(b'this is not a database' * 50)
        r = client.post(f'/api/backup/{bad}/restore')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(titles(), ['safe'])

    def test_chosen_folder_is_used_and_checked(self):
        add_prompt('one')
        other = os.path.join(tempfile.mkdtemp(prefix='plfolder-'), 'My Backups')
        r = client.post('/api/backup/auto', json={'folder': other})
        self.assertEqual(r.status_code, 200, r.data)
        plapp.run_auto_backup(force=True)
        self.assertEqual(len([f for f in os.listdir(other) if plapp._AUTO_BACKUP_RE.match(f)]), 1)
        self.assertEqual(client.get('/api/backup').get_json()[0]['kind'], 'auto')
        self.assertEqual(client.post('/api/backup/auto', json={'folder': 'relative/path'}).status_code, 400)
        inside = os.path.join(plapp.get_data_dir(), 'backups')
        self.assertEqual(client.post('/api/backup/auto', json={'folder': inside}).status_code, 400)
        self.assertEqual(client.post('/api/backup/auto', json={'every_hours': 5}).status_code, 400)

    def test_failure_is_reported_not_hidden(self):
        add_prompt('one')
        blocker = os.path.join(tempfile.mkdtemp(prefix='plblock-'), 'file')
        open(blocker, 'w').close()
        plapp.set_setting('backup_folder', os.path.join(blocker, 'sub'))
        st = plapp.run_auto_backup(force=True)
        self.assertTrue(st['error'])
        self.assertTrue(client.get('/api/backup/auto').get_json()['status']['error'])
        plapp.set_setting('backup_folder', '')
        st = plapp.run_auto_backup(force=True)
        self.assertEqual(st['error'], '')


if __name__ == '__main__':
    unittest.main()
