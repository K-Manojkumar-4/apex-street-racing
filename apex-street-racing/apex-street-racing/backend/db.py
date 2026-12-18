"""SQLite access + safe, versioned schema migrations (PRAGMA user_version)."""
import sqlite3

SCHEMA_VERSION = 2


def connect(path):
    c = sqlite3.connect(path, timeout=5)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON')
    return c


def migrate(c):
    v = c.execute('PRAGMA user_version').fetchone()[0]
    if v < 1:  # v1: profiles + free-mode leaderboard (also adopts databases made by older builds)
        c.execute('CREATE TABLE IF NOT EXISTS players(name TEXT PRIMARY KEY, data TEXT NOT NULL, updated REAL)')
        c.execute('CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, mode TEXT, time REAL, car TEXT, created REAL)')
    if v < 2:  # v2: sequential career
        c.execute('''CREATE TABLE IF NOT EXISTS career_progress(
            player TEXT NOT NULL, mission_id INTEGER NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
            best_time REAL, best_rating TEXT, plays INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0,
            first_reward_paid INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player, mission_id))''')
        c.execute('''CREATE TABLE IF NOT EXISTS run_tokens(
            token TEXT PRIMARY KEY, player TEXT NOT NULL, mission_id INTEGER NOT NULL, created REAL NOT NULL, used INTEGER NOT NULL DEFAULT 0)''')
    c.execute(f'PRAGMA user_version={SCHEMA_VERSION}')
    c.commit()
