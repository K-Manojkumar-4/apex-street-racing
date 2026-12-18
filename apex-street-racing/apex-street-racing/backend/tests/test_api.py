import os, shutil, subprocess, sys
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
os.environ['APEX_LAZY'] = '1'
import app as appmod, career, db, missions_data  # noqa: E402


@pytest.fixture()
def dbpath(tmp_path):
    return str(tmp_path / 'test.db')


@pytest.fixture()
def client(dbpath):
    return appmod.create_app(dbpath).test_client()


def run_ok(client, name, mid, hp=100, rank=1, t=30):
    tok = client.post(f'/api/career/{name}/start', json={'mission_id': mid}).get_json()['token']
    return client.post(f'/api/career/{name}/complete', json={'mission_id': mid, 'token': tok, 'time': t, 'hp': hp, 'rank': rank})


def test_imports_and_startup(client):
    assert client.get('/api/health').get_json()['ok'] is True
    assert client.get('/').status_code == 200
    assert client.get('/game.js').status_code == 200


def test_database_created_and_migrated(dbpath):
    appmod.create_app(dbpath)
    c = db.connect(dbpath)
    tables = {r[0] for r in c.execute("select name from sqlite_master where type='table'")}
    assert {'players', 'scores', 'career_progress', 'run_tokens'} <= tables
    assert c.execute('PRAGMA user_version').fetchone()[0] == db.SCHEMA_VERSION
    db.migrate(c)  # idempotent


def test_twenty_missions_defined_and_playable_shapes():
    ms = missions_data.MISSIONS
    assert [m['id'] for m in ms] == list(range(1, 21))
    for m in ms:
        assert m['stages'] and m['obj'] and m['desc']
        for st in m['stages']:
            assert st['t'] in ('race', 'skill', 'police')


def test_only_first_mission_unlocked_initially(client):
    ms = client.get('/api/career/Ann').get_json()['missions']
    assert ms[0]['status'] == 'unlocked'
    assert all(m['status'] == 'locked' for m in ms[1:])
    assert ms[1]['lock_reason']


def test_cannot_start_locked_mission(client):
    r = client.post('/api/career/Ann/start', json={'mission_id': 2})
    assert r.status_code == 403 and 'locked' in r.get_json()['error']
    assert client.post('/api/career/Ann/start', json={'mission_id': 99}).status_code == 404


def test_completion_unlocks_only_next(client):
    r = run_ok(client, 'Ann', 1)
    j = r.get_json()
    assert r.status_code == 200 and j['next_unlocked'] == 2 and j['reward'] > 300
    ms = client.get('/api/career/Ann').get_json()['missions']
    assert [m['status'] for m in ms[:3]] == ['completed', 'unlocked', 'locked']
    assert client.post('/api/career/Ann/start', json={'mission_id': 3}).status_code == 403  # no skipping


def test_failure_does_not_unlock_and_retry_works(client):
    tok = client.post('/api/career/Ann/start', json={'mission_id': 1}).get_json()['token']
    assert client.post('/api/career/Ann/fail', json={'mission_id': 1, 'token': tok, 'reason': 'x'}).status_code == 200
    ms = client.get('/api/career/Ann').get_json()['missions']
    assert ms[0]['status'] == 'unlocked' and ms[1]['status'] == 'locked' and ms[0]['fails'] == 1
    assert client.post('/api/career/Ann/complete', json={'mission_id': 1, 'token': tok, 'time': 20, 'hp': 100}).status_code in (403, 409)  # failed run cannot then be 'completed'
    assert run_ok(client, 'Ann', 1).status_code == 200  # retry


def test_duplicate_reward_prevention(client):
    tok = client.post('/api/career/Ann/start', json={'mission_id': 1}).get_json()['token']
    body = {'mission_id': 1, 'token': tok, 'time': 30, 'hp': 100, 'rank': 1}
    a = client.post('/api/career/Ann/complete', json=body)
    credits_after = client.get('/api/profile/Ann').get_json()['credits']
    b = client.post('/api/career/Ann/complete', json=body)  # replayed request
    assert a.status_code == 200 and b.status_code == 409
    assert client.get('/api/profile/Ann').get_json()['credits'] == credits_after


def test_replay_pays_reduced_reward_and_no_second_unlock_reward(client):
    first = run_ok(client, 'Ann', 1).get_json()
    again = run_ok(client, 'Ann', 1).get_json()
    assert first['first_time'] and not again['first_time'] and again['reward'] < first['reward']


def test_implausible_results_rejected(client):
    tok = client.post('/api/career/Ann/start', json={'mission_id': 1}).get_json()['token']
    for bad in ({'time': 0.1, 'hp': 100}, {'time': 30, 'hp': 500}, {'time': 'x', 'hp': 1}):
        r = client.post('/api/career/Ann/complete', json={'mission_id': 1, 'token': tok, **bad})
        assert r.status_code == 400
    assert client.post('/api/career/Ann/complete', json={'mission_id': 1, 'token': 'nope', 'time': 30, 'hp': 100}).status_code == 403


def test_vehicle_unlock_saved_once(client):
    for i in range(1, 6):
        assert run_ok(client, 'Ann', i).status_code == 200
    assert 'sr' in client.get('/api/profile/Ann').get_json()['unlocked']


def test_full_campaign_in_order(client):
    for i in range(1, 21):
        assert run_ok(client, 'Ann', i).status_code == 200, i
    st = client.get('/api/career/Ann').get_json()
    assert st['current'] is None and all(m['status'] == 'completed' for m in st['missions'])
    assert set(st['unlocked_cars']) >= {'vx', 'ky', 'sr', 'nv', 'hz'}


def test_persistence_across_server_restart(dbpath):
    c1 = appmod.create_app(dbpath).test_client()
    run_ok(c1, 'Ann', 1)
    c1.put('/api/profile/Ann', json={'car': 'ky', 'paint': {'ky': '#00ff00'}})
    c2 = appmod.create_app(dbpath).test_client()  # "restart"
    st = c2.get('/api/career/Ann').get_json()
    assert st['missions'][0]['status'] == 'completed' and st['missions'][1]['status'] == 'unlocked'
    p = c2.get('/api/profile/Ann').get_json()
    assert p['car'] == 'ky' and p['paint']['ky'] == '#00ff00' and p['credits'] > 1500


def test_players_are_isolated(client):
    run_ok(client, 'Ann', 1)
    assert client.get('/api/career/Bob').get_json()['missions'][1]['status'] == 'locked'


def test_restart_logic_new_token_each_run_old_token_dead(client):
    t1 = client.post('/api/career/Ann/start', json={'mission_id': 1}).get_json()['token']
    t2 = client.post('/api/career/Ann/start', json={'mission_id': 1}).get_json()['token']  # restart
    assert t1 != t2
    assert client.post('/api/career/Ann/complete', json={'mission_id': 1, 'token': t1, 'time': 30, 'hp': 100}).status_code == 403
    assert client.post('/api/career/Ann/complete', json={'mission_id': 1, 'token': t2, 'time': 30, 'hp': 100}).status_code == 200


def test_api_error_handling(client):
    assert client.post('/api/career/Ann/start', data='notjson', content_type='text/plain').status_code == 400
    assert client.post('/api/career/Ann/start', json={}).status_code == 400
    assert client.get('/api/nope').status_code == 404
    assert client.post('/api/scores', json={'mode': 'bogus', 'time': 5}).status_code == 400
    assert client.put('/api/profile/Ann', data='x', content_type='text/plain').status_code == 400


def test_save_load_profile_roundtrip_and_scores(client):
    client.put('/api/profile/Ann', json={'credits': 777, 'unlocked': ['vx'], 'settings': {'v': 4, 'preset': 'low'}})
    p = client.get('/api/profile/Ann').get_json()
    assert p['credits'] == 777 and p['settings']['preset'] == 'low'
    assert client.post('/api/scores', json={'player': 'Ann', 'mode': 'drift', 'time': 5400, 'car': 'vx'}).status_code == 200
    assert client.get('/api/leaderboard?mode=drift').get_json()[0]['time'] == 5400


def test_vehicle_api(client):
    v = client.get('/api/vehicles').get_json()
    assert len(v) == 5 and {'acc', 'top', 'grip', 'brake', 'nit'} <= set(v[0])


@pytest.mark.skipif(shutil.which('node') is None, reason='node not installed')
def test_client_logic_harness():
    """Runs the real game.js against stubbed WebGL/DOM (NOT a browser): state machine, damage, restart, mission rules."""
    root = os.path.join(os.path.dirname(__file__), '..', '..')
    r = subprocess.run(['node', os.path.join(root, 'tests', 'logic_harness.js')], capture_output=True, text=True, timeout=120, cwd=root)
    lines = r.stdout.splitlines()
    assert not [l for l in lines if l.startswith('FAIL')], r.stdout
    assert sum(l.startswith('PASS') for l in lines) >= 60, r.stdout + r.stderr
    assert r.returncode == 0
