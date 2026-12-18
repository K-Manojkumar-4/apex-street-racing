# Expansion 06 report (what was actually done and verified)

## Environment of the checks
Sandbox: Python 3.12.3, Flask 3.1.3, Node 22. **No web browser was available, so NO real-browser gameplay test and NO FPS measurement was performed.** Browser-level behaviour (visuals, real frame rate, keyboard feel, sound) is unverified.

## Bugs found (audit) and fixed
| # | Problem found | Fix |
|---|---|---|
| 1 | Delayed results screens (`setTimeout`) could fire after quit/restart -> stale screen over the new game; one also read `race.mode` after `race` was cleared (TypeError) | epoch-guarded `later()`; values captured before the timer |
| 2 | Network calls had no timeout -> loading screen could hang forever | `apiRaw` with 5 s abort; 20 s startup watchdog with Reload button |
| 3 | An exception in the frame loop spammed errors / left the player stuck | try/catch in loop; after 5 consecutive errors -> ERROR_RECOVERY screen (return to menu / reload); global `onerror` + `unhandledrejection` handlers |
| 4 | Per-frame garbage: ~8 Color + 1 Vector3 allocations in `envUpdate`, 1200 array allocations/frame in rain | preallocated temporaries; direct typed-array writes, only active drops |
| 5 | HUD rewrote DOM + redrew minimap every frame | throttled to ~11 Hz |
| 6 | Traffic cars had ~15 meshes each (rims, spoiler) | 'lite' traffic model, tighter draw distance (300 m) |
| 7 | Default graphics preset too heavy for mid-range PCs | default Medium; automatic quality step-down after sustained < 26 FPS |
| 8 | Rival cars from earlier races stayed in the world (ghost cars) | removed in `clearEvent`/`setupStage` |
| 9 | Career unlocks/rewards decided in the browser (spoofable, not durable) | moved to Python: tokens, sequential unlock, duplicate-reward prevention, SQLite persistence |
| 10 | Possible duplicate loops / simultaneous restarts | `loopOn` guard, `starting`/`restarting` guards |

## Files changed / added
Added: `backend/{db,career,profile,vehicles,missions_data}.py`, `backend/tests/test_api.py`, `tests/logic_harness.js`, `tests/logic_tests.js`, `docs/REPORT.md`, `.gitignore`. Rewritten: `backend/app.py` (factory, error handlers). Modified: `frontend/game.js`, `frontend/index.html`, `README.md`, `requirements.txt`, `package.json`.
Dependencies: Flask (web/API), pytest (tests). Not added: Pygame-ce / Panda3D — they cannot render into the browser and would not replace Three.js; adding them would be unjustified.

## Tests executed (results as run)
- `pytest backend/tests`: **19 passed, 0 failed** (imports/startup, DB creation + migration idempotence, 20-mission shapes, only-first-unlocked, locked start rejected, completion unlocks only next, failure does not unlock + retry, duplicate-reward prevention (409), replay reduced reward, implausible results rejected, vehicle unlock once, full 20-mission campaign in order, persistence across server restart, player isolation, restart token supersession, API error handling, profile/score save-load, vehicle API, plus the logic harness).
- `node tests/logic_harness.js`: **83 passed, 0 failed.** This runs the real `game.js` with stubbed WebGL/DOM against the real Flask+SQLite server: boot, state names, locked-mission refusal, damage rules, destruction fires once, MISSION_FAILED, 5 fail/restart cycles, simultaneous restart safety, mission completion unlocking the next, duplicate completion rejected, persistence after server restart, all 20 missions started and completed in order (multi-stage missions 19/20 advance), mission-specific failure rules, stale-results fix, all older modes, error recovery.
- Real server smoke test with curl: `/`, `/game.js` 200; career API returns 20 missions, only #1 unlocked.

## NOT verified (be skeptical of these until you play)
Real browser rendering and console errors, real FPS/memory, keyboard/mouse feel, audio, visual quality of fire/explosion, whether missions are *fun/balanced* (time limits and AI speeds are untuned estimates), mouse clicks on map markers.

## Remaining limitations
Not implemented from the brief: chunk streaming / LOD for the world (whole city is loaded; mitigated by merged meshes, culling and quality presets), Rapier physics, glTF assets, enterable interiors, other map regions. The central "state manager" is a derived/observed state name (`gsName()`, shown next to the FPS counter, unexpected transitions are logged) rather than a hard-enforcing FSM. The server trusts the client's reported time/health/rank (bounds-checked only) — fine for a local single-player game, not cheat-proof.
