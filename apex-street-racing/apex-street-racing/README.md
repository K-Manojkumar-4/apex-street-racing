# APEX STREET RACING — Neon Bay

Python-first browser racing game. **Flask + SQLite** run the application, career rules, saves and APIs; **Three.js (r128, loaded from cdnjs)** renders the 3D world in the browser (Python cannot render browser 3D, so JS is used only for rendering, input and real-time gameplay).

## Windows setup (VS Code terminal, from the folder containing `backend`, `frontend`, `requirements.txt`)
    python -m venv .venv
    .venv\Scripts\activate
    pip install -r requirements.txt
    python backend/app.py
Open http://127.0.0.1:5000 in Chrome/Edge (internet needed once for the three.js CDN). Stop the server with Ctrl+C.
macOS/Linux: `python3 -m venv .venv && source .venv/bin/activate`.

## Controls
W/Up throttle · S/Down brake/reverse · A/D or arrows steer · Space handbrake · Shift nitro · C camera · R reset · Esc pause. Mouse for all menus and the world map.

## Career (Story Missions)
20 missions in 4 chapters. **Only mission 01 starts unlocked. A mission unlocks only when the previous one is completed; failing never unlocks.** Completed missions can be replayed (40% reward). The server is authoritative: it issues a one-time run token per attempt, validates completion, pays rewards once, and stores progress.
Open missions from: main menu > Story Missions, pause > Missions, world map (gold M = available, green = done, grey = locked), or by driving into a mission marker in Free Roam.
Honest stand-ins: *Mountain Run* is a long switchback route through the city (no mountains yet); *Airport Drag* uses the longest straight in the city (no airport yet).

## Tests
    python -m pytest backend/tests -q      # 18 backend tests + runs the logic harness below
    node tests/logic_harness.js            # runs the real game.js (stubbed WebGL/DOM, NOT a browser) against a real Flask+SQLite server
    node --check frontend/game.js
Reset a player's career: `DELETE /api/career/<name>` (or delete `backend/apex.db`).

## Save data
`backend/apex.db` (SQLite; override with env var `APEX_DB`). Schema is versioned with `PRAGMA user_version` migrations in `backend/db.py`. Safe to delete to start fresh.

## Project layout
    backend/app.py            Flask app factory + routes        backend/career.py   unlock/reward/token rules
    backend/db.py             SQLite + migrations               backend/missions_data.py  the 20 missions
    backend/profile.py        player profile storage            backend/vehicles.py       car stats (served at /api/vehicles)
    backend/tests/            pytest                            tests/                    node logic harness
    frontend/index.html, game.js   UI + Three.js game          docs/REPORT.md            audit & test report

## Troubleshooting
- **Stuck on "Loading"**: the page shows an error + Reload button after 20 s. Usually means no internet (CDN) or the server is not running. Check the terminal and F12 console.
- **Port 5000 in use**: `set APEX_PORT=5001` then run again (PowerShell: `$env:APEX_PORT=5001`).
- **Low FPS**: Settings > Preset Low, or lower Render scale. The game also lowers the preset automatically after ~4 s under 26 FPS.
- **"SOMETHING WENT WRONG" screen**: press Return to Main Menu; send the F12 console text.
- **Career shows unavailable**: backend not reachable; restart `python backend/app.py`.
