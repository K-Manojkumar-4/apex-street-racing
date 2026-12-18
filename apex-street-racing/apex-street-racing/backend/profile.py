"""Player profile storage (JSON blob per player)."""
import copy, json, time

DEFAULT = {'credits': 1500, 'unlocked': ['vx', 'ky'], 'car': 'vx', 'paint': {}, 'rim': '#c9ccd4',
           'up': {'eng': 0, 'nit': 0, 'han': 0}, 'settings': {}}


def clean(name):
    return (name or 'Racer').strip()[:16] or 'Racer'


def load(c, name):
    name = clean(name)
    r = c.execute('SELECT data FROM players WHERE name=?', (name,)).fetchone()
    if r:
        d = json.loads(r['data'])
        for k, v in DEFAULT.items():
            d.setdefault(k, copy.deepcopy(v))
        return d
    d = copy.deepcopy(DEFAULT)
    save(c, name, d)
    return d


def save(c, name, d):
    c.execute('INSERT OR REPLACE INTO players VALUES(?,?,?)', (clean(name), json.dumps(d), time.time()))
    c.commit()
