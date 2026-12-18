const ok = __ok, sleep = __sleep;
const finishRun = async (hold = 400) => { race.cd = 0; update(.05); race.done = true; onRaceDone(); for (let i = 0; i < 60 && pendingSave; i++) await sleep(50); };
const wreck_ = async () => { for (let i = 0; i < 12; i++) { P.imp = 0; impact(60, 1, 0); } for (let i = 0; i < 90; i++) { destrUpdate(.05); fxUpdate(.05); } await sleep(60); };
// ---- boot / data from Python ----
ok(state === 'menu' && gsName() === 'MAIN_MENU', 'boot reaches MAIN_MENU, state=' + gsName());
ok(MISSIONS.length === 20 && CARS.length === 5, 'missions (20) and vehicles (5) loaded from the Python backend');
ok(MISSIONS[0].status === 'unlocked' && MISSIONS.slice(1).every(m => m.status === 'locked'), 'fresh career: only mission 1 unlocked');
for (let i = 0; i < 5; i++) update(.016); ok(true, 'update() runs in menu');
// ---- sequential unlock enforced end-to-end ----
ok((await startMission(2)) === false && mission === null, 'locked mission 2 cannot be started');
ok((await startMission(1)) === true && mission && mission.token && mission.state === 'READY', 'mission 1 starts with a server run token');
ok(gsName() === 'MISSION_STARTING', 'state MISSION_STARTING during countdown');
race.cd = 0; update(.05); ok(mission.state === 'RUNNING' && gsName() === 'RACING', 'RUNNING / RACING after countdown');
paused = true; ok(gsName() === 'PAUSED', 'PAUSED state'); paused = false;
for (let i = 0; i < 10; i++) update(.016);
// ---- damage rules ----
P.imp = 0; impact(5, 1, 0); ok(P.hp === 100, 'wall hit at 5 m/s: no damage');
P.imp = 0; impact(12, 1, 0); ok(P.hp < 100 && P.hp > 90 && !P.dead, 'wall hit at 12 m/s: minor damage hp=' + P.hp.toFixed(1));
// ---- failure does NOT unlock, retry works ----
let nb = 0; const ob = boom; boom = () => { nb++; ob(); };
await wreck_();
ok(nb === 1 && wreck && mission.state === 'FAILED' && gsName() === 'MISSION_FAILED', 'destroyed: explosion once, MISSION_FAILED, nb=' + nb);
await sleep(200); await loadCareer();
ok(MISSIONS[1].status === 'locked' && MISSIONS[0].fails === 1, 'failure recorded on server; mission 2 still locked');
const tok1 = mission.token;
await restartMission(); await sleep(100);
ok(mission.state === 'READY' && P.hp === 100 && !P.dead && destr === null && !wreck && race.cp === 0 && race.t === 0 && !restarting && mission.token !== tok1, 'restart: car/health/timer/checkpoints reset, new run token');
for (let r = 0; r < 4; r++) { race.cd = 0; update(.05); await wreck_(); await restartMission(); }
ok(mission.state === 'READY' && deb.every(d => !d.m.visible), '5 fail/restart cycles OK, no leftover debris');
ok((await Promise.all([restartMission(), restartMission(), restartMission()]), mission.state === 'READY'), 'simultaneous restart requests are safe');
// ---- completion unlocks next, saved once ----
const before = profile.credits;
race.cd = 0; update(.05); race.done = true; onRaceDone(); onRaceDone();
for (let i = 0; i < 60 && pendingSave; i++) await sleep(50);
ok(mission.state === 'COMPLETED' && gsName() === 'MISSION_COMPLETED', 'mission 1 COMPLETED');
ok(MISSIONS[0].status === 'completed' && MISSIONS[1].status === 'unlocked' && MISSIONS[2].status === 'locked', 'mission 2 unlocked, mission 3 still locked');
ok(profile.credits > before, 'reward paid once: ' + before + ' -> ' + profile.credits);
const rr = await apiRaw('/api/career/' + enc() + '/complete', { method: 'POST', body: { mission_id: 1, token: mission.token, time: 30, hp: 100, rank: 1 } });
ok(rr.status === 409, 'replaying the same completion is rejected (409) - no duplicate reward');
ok((await startMission(3)) === false, 'cannot skip to mission 3');
// ---- persistence across server restart ----
await __restartServer(); await loadCareer();
ok(MISSIONS[0].status === 'completed' && MISSIONS[1].status === 'unlocked', 'career persisted after server restart');
const p = await api('/api/profile/' + enc()); ok(p && p.credits === profile.credits, 'credits persisted after restart');
// ---- play through missions 2..20 in order, exercising each mission type ----
const sim = { win: async () => finishRun(), };
for (let id = 2; id <= 20; id++) {
  ok(await startMission(id), 'mission ' + id + ' (' + MISSIONS[id - 1].name + ') starts');
  const st = mission.stage;
  if (st.t === 'race') { for (let k = 0; k < mission.def.stages.length; k++) { race.cd = 0; update(.05); race.ai.forEach(a => a.done = false); race.done = true; onRaceDone(); if (k < mission.def.stages.length - 1) ok(mission.state === 'READY', '  stage ' + (k + 2) + ' begins'); } }
  else if (st.t === 'skill') { update(.05); skill.score = st.target + 1; skillUpdate(.05); }
  else if (st.t === 'police') { update(.05); escT = 7; missionTick(.05); P.x = btarget.x; P.z = btarget.z; missionTick(.05); }
  for (let i = 0; i < 60 && pendingSave; i++) await sleep(50);
  ok(mission.state === 'COMPLETED', '  mission ' + id + ' completed');
}
ok(MISSIONS.every(m => m.status === 'completed') && career.current === null, 'all 20 missions completed in order');
ok(profile.unlocked.includes('sr') && profile.unlocked.includes('nv') && profile.unlocked.includes('hz'), 'vehicle unlocks saved');
// ---- mission-specific failure rules ----
await startMission(4); race.cd = 0; update(.05); race.t = 999; raceUpdate(.05); ok(mission.state === 'FAILED' && els.f_reason.textContent === 'Time expired', 'timed mission fails on timeout');
await startMission(7); race.cd = 0; update(.05); const T = traffic[0]; for (let i = 0; i < 3; i++) { T.hitT = -99; bump(T.x, T.z, 10, T); } missionTick(.05); ok(mission.state === 'FAILED', 'traffic-collision limit fails mission 7');
await startMission(14); race.cd = 0; update(.05); P.hp = 50; missionTick(.05); ok(mission.state === 'FAILED', 'damage-threshold fails mission 14');
await startMission(16); race.cd = 0; update(.05); bustT = 3; missionTick(.05); ok(mission.state === 'FAILED', 'busted fails highway pursuit (16)');
await startMission(3); race.cd = 0; update(.05); race.done = true; race.ai[0].done = true; onRaceDone(); ok(mission.state === 'FAILED', 'not finishing 1st fails a win-required mission');
// ---- stale-screen bug fix & other modes ----
startMode('circuit'); race.cd = 0; update(.05); race.done = true; finishRace(); clearEvent(); await sleep(1800);
ok(state !== 'results', 'delayed results screen no longer pops up after quitting (stuck-screen fix)');
for (const m of ['free', 'circuit', 'sprint', 'trial', 'police', 'drift', 'drag']) { startMode(m); for (let i = 0; i < 5; i++) update(.016); P.imp = 0; impact(40, 1, 0); ok(mission === null && P.hp === 100, m + ' mode runs; no damage outside missions'); }
// ---- error recovery ----
recover('test error'); ok(state === 'error' && gsName() === 'ERROR_RECOVERY', 'ERROR_RECOVERY state reachable');
act('errmenu'); ok(state === 'menu', 'recovery returns to main menu');
