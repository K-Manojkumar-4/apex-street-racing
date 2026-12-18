"""APEX STREET RACING - Flask application factory (Python-first backend)."""
import os, sqlite3, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flask import Flask, g, jsonify, request, send_from_directory

import career, db, profile as prof
from vehicles import VEHICLES

BASE = os.path.dirname(os.path.abspath(__file__))
FRONT = os.path.join(BASE, '..', 'frontend')
SCORE_MODES = {'circuit', 'sprint', 'trial', 'police', 'drag', 'drift'}


def create_app(db_path=None):
    app = Flask(__name__, static_folder=None)
    app.config['DB'] = db_path or os.environ.get('APEX_DB', os.path.join(BASE, 'apex.db'))
    with db.connect(app.config['DB']) as c:
        db.migrate(c)

    def conn():
        if 'c' not in g:
            g.c = db.connect(app.config['DB'])
        return g.c

    @app.teardown_appcontext
    def close(_):
        c = g.pop('c', None)
        if c is not None:
            c.close()

    @app.errorhandler(career.CareerError)
    def career_err(e):
        return jsonify(error=str(e), reason=str(e)), e.status

    @app.errorhandler(sqlite3.Error)
    def sql_err(e):
        app.logger.exception('database error')
        return jsonify(error='database unavailable, progress not saved'), 503

    @app.errorhandler(404)
    def nf(_):
        return jsonify(error='not found'), 404

    @app.errorhandler(Exception)
    def other(e):
        if hasattr(e, 'code') and isinstance(e.code, int):
            return jsonify(error=getattr(e, 'description', 'error')), e.code
        app.logger.exception('unhandled')
        return jsonify(error='server error'), 500

    def body():
        d = request.get_json(silent=True)
        if not isinstance(d, dict):
            raise career.CareerError('JSON object body required', 400)
        return d

    @app.get('/api/health')
    def health():
        return jsonify(ok=True, schema=db.SCHEMA_VERSION)

    @app.get('/api/vehicles')
    def vehicles():
        return jsonify(VEHICLES)

    @app.get('/api/profile/<name>')
    def get_profile(name):
        return jsonify(prof.load(conn(), name))

    @app.put('/api/profile/<name>')
    def put_profile(name):
        d = body()
        cur = prof.load(conn(), name)
        keep = {k: d[k] for k in ('credits', 'unlocked', 'car', 'paint', 'rim', 'up', 'settings') if k in d}
        if 'credits' in keep:
            keep['credits'] = max(0, int(keep['credits']))
        cur.update(keep)
        prof.save(conn(), name, cur)
        return jsonify(ok=True)

    @app.get('/api/career/<name>')
    def career_state(name):
        return jsonify(career.state(conn(), name))

    @app.post('/api/career/<name>/start')
    def career_start(name):
        mid = body().get('mission_id')
        if not isinstance(mid, int):
            raise career.CareerError('mission_id required')
        return jsonify(career.start(conn(), name, mid))

    @app.post('/api/career/<name>/complete')
    def career_complete(name):
        d = body()
        if not isinstance(d.get('mission_id'), int) or not isinstance(d.get('token'), str):
            raise career.CareerError('mission_id and token required')
        return jsonify(career.complete(conn(), name, d['mission_id'], d['token'], d.get('time'), d.get('hp'), d.get('rank', 1)))

    @app.post('/api/career/<name>/fail')
    def career_fail(name):
        d = body()
        if not isinstance(d.get('mission_id'), int) or not isinstance(d.get('token'), str):
            raise career.CareerError('mission_id and token required')
        return jsonify(career.fail(conn(), name, d['mission_id'], d['token'], d.get('reason', '')))

    @app.delete('/api/career/<name>')
    def career_reset(name):
        return jsonify(career.reset(conn(), name))

    @app.post('/api/scores')
    def post_score():
        d = body()
        try:
            t = float(d['time'])
        except (KeyError, ValueError, TypeError):
            raise career.CareerError('bad time')
        if d.get('mode') not in SCORE_MODES or not (1 < t < (1e7 if d['mode'] == 'drift' else 3600)):
            raise career.CareerError('invalid score')
        c = conn()
        with c:
            c.execute('INSERT INTO scores(player,mode,time,car,created) VALUES(?,?,?,?,strftime("%s","now"))',
                      (prof.clean(d.get('player')), d['mode'], t, str(d.get('car', ''))[:20]))
        return jsonify(ok=True)

    @app.get('/api/leaderboard')
    def board():
        mode = request.args.get('mode', 'circuit')
        order = 'DESC' if mode in ('police', 'drift') else 'ASC'
        rows = conn().execute(f'SELECT player,time,car FROM scores WHERE mode=? ORDER BY time {order} LIMIT 10', (mode,)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.get('/')
    def index():
        return send_from_directory(FRONT, 'index.html')

    @app.get('/<path:p>')
    def static_files(p):
        return send_from_directory(FRONT, p)

    return app


app = create_app() if __name__ != '__main__' and os.environ.get('APEX_LAZY') != '1' else None

if __name__ == '__main__':
    create_app().run(host='127.0.0.1', port=int(os.environ.get('APEX_PORT', 5000)), debug=False)
