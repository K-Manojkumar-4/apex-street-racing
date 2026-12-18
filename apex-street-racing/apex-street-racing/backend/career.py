"""Sequential career rules. The server is authoritative for unlocks, rewards and duplicate prevention."""
import secrets, time
from missions_data import MISSIONS, BY_ID
import profile as prof

REPLAY_FACTOR = 0.4
MIN_TIME = 3.0


class CareerError(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


def _rows(c, player):
    return {r['mission_id']: r for r in c.execute('SELECT * FROM career_progress WHERE player=?', (player,))}


def statuses(c, player):
    rows = _rows(c, player)
    out, prev_done = [], True
    for m in MISSIONS:
        r = rows.get(m['id'])
        done = bool(r and r['completed'])
        status = 'completed' if done else ('unlocked' if prev_done else 'locked')
        out.append({**m, 'status': status, 'best': r['best_time'] if r else None, 'rating': r['best_rating'] if r else None,
                    'plays': r['plays'] if r else 0, 'fails': r['fails'] if r else 0,
                    'lock_reason': None if status != 'locked' else f"Complete mission {m['id'] - 1:02d} first"})
        prev_done = done
    return out


def state(c, player):
    player = prof.clean(player)
    p = prof.load(c, player)
    ms = statuses(c, player)
    cur = next((m['id'] for m in ms if m['status'] == 'unlocked'), None)
    return {'player': player, 'credits': p['credits'], 'unlocked_cars': p['unlocked'], 'current': cur, 'missions': ms}


def _status_of(c, player, mid):
    if mid not in BY_ID:
        raise CareerError('unknown mission', 404)
    return next(m for m in statuses(c, player) if m['id'] == mid)['status']


def start(c, player, mid):
    player = prof.clean(player)
    st = _status_of(c, player, mid)
    if st == 'locked':
        raise CareerError(f'Mission {mid:02d} is locked: complete mission {mid - 1:02d} first', 403)
    token = secrets.token_hex(16)
    with c:
        c.execute('UPDATE run_tokens SET used=2 WHERE player=? AND used=0', (player,))  # only one live run per player
        c.execute('INSERT INTO run_tokens VALUES(?,?,?,?,0)', (token, player, mid, time.time()))
        c.execute('INSERT OR IGNORE INTO career_progress(player,mission_id) VALUES(?,?)', (player, mid))
        c.execute('UPDATE career_progress SET plays=plays+1 WHERE player=? AND mission_id=?', (player, mid))
    return {'token': token, 'mission_id': mid, 'status': st}


def _consume(c, player, mid, token):
    cur = c.execute('UPDATE run_tokens SET used=1 WHERE token=? AND player=? AND mission_id=? AND used=0', (token, player, mid))
    if cur.rowcount != 1:
        row = c.execute('SELECT used FROM run_tokens WHERE token=?', (token,)).fetchone()
        if row and row['used'] == 1:
            raise CareerError('run already recorded', 409)
        raise CareerError('invalid, expired or superseded run token', 403)


def rating_for(hp):
    return 'S' if hp >= 90 else 'A' if hp >= 70 else 'B' if hp >= 40 else 'C'


def complete(c, player, mid, token, elapsed, hp, rank):
    player = prof.clean(player)
    if mid not in BY_ID:
        raise CareerError('unknown mission', 404)
    try:
        elapsed, hp, rank = float(elapsed), float(hp), int(rank)
    except (TypeError, ValueError):
        raise CareerError('bad result payload')
    if not (MIN_TIME <= elapsed < 7200) or not (0 <= hp <= 100) or not (1 <= rank <= 8):
        raise CareerError('implausible result rejected')
    m = BY_ID[mid]
    with c:
        _consume(c, player, mid, token)
        if _status_of(c, player, mid) == 'locked':  # defence in depth
            raise CareerError('mission locked', 403)
        row = c.execute('SELECT * FROM career_progress WHERE player=? AND mission_id=?', (player, mid)).fetchone()
        first = not (row and row['first_reward_paid'])
        lim = (m['stages'][0].get('limit') or 0)
        bonus = round(hp * 5 + max(0, lim - elapsed) * 10 + (250 if rank == 1 else 0))
        reward = round(m['reward'] * (1 if first else REPLAY_FACTOR) + bonus / 10)
        rating = rating_for(hp)
        best = elapsed if not (row and row['best_time']) else min(row['best_time'], elapsed)
        c.execute('UPDATE career_progress SET completed=1, best_time=?, best_rating=?, first_reward_paid=1 WHERE player=? AND mission_id=?', (best, rating, player, mid))
        p = prof.load(c, player)
        p['credits'] += reward
        new_cars = []
        if first and m['unlock_car'] and m['unlock_car'] not in p['unlocked']:
            p['unlocked'].append(m['unlock_car'])
            new_cars.append(m['unlock_car'])
        c.execute('INSERT OR REPLACE INTO players VALUES(?,?,?)', (player, __import__('json').dumps(p), time.time()))
    nxt = BY_ID.get(mid + 1)
    return {'reward': reward, 'bonus': bonus, 'rating': rating, 'first_time': first, 'credits': p['credits'],
            'unlocked_cars': new_cars, 'next_unlocked': nxt['id'] if nxt else None, 'next_name': nxt['name'] if nxt else None}


def fail(c, player, mid, token, reason=''):
    player = prof.clean(player)
    if mid not in BY_ID:
        raise CareerError('unknown mission', 404)
    with c:
        _consume(c, player, mid, token)
        c.execute('UPDATE career_progress SET fails=fails+1 WHERE player=? AND mission_id=?', (player, mid))
    return {'ok': True, 'unlocked_next': False}


def reset(c, player):
    player = prof.clean(player)
    with c:
        c.execute('DELETE FROM career_progress WHERE player=?', (player,))
        c.execute('DELETE FROM run_tokens WHERE player=?', (player,))
    return {'ok': True}
