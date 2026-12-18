"""The 20-mission career. Stage dicts are executed by the browser game; grid coords are (i, j) intersections."""
CHAPTERS = {1: 'BEGINNER STREET RACER', 2: 'RISING RACER', 3: 'STREET LEGEND', 4: 'APEX ELITE'}


def race(route, **kw):
    return {'t': 'race', 'route': route, **kw}


def m(mid, ch, name, diff, reward, weather, loc, desc, obj, stages, unlock_car=None):
    return {'id': mid, 'chapter': ch, 'chapter_name': CHAPTERS[ch], 'name': name, 'diff': diff, 'reward': reward,
            'weather': weather, 'loc': list(loc), 'desc': desc, 'obj': obj, 'stages': stages, 'unlock_car': unlock_car}


MISSIONS = [
    m(1, 1, 'FIRST DRIVE', 'Easy', 300, 'clear', (1, 0), 'Learn acceleration, braking, steering and handling by following the beacon.', ['Follow the beacon through every checkpoint'], [race('first', ai=0, hint=True)]),
    m(2, 1, 'CITY CHECKPOINT', 'Easy', 450, 'clear', (-1, 0), 'Hit every checkpoint before the clock runs out.', ['Reach all 8 checkpoints', 'Within the time limit'], [race('check', ai=0, limit=70)]),
    m(3, 1, 'FIRST COMPETITION', 'Normal', 700, 'clear', (-2, -2), 'Your first street race against three rivals.', ['Finish 1st'], [race('circuit', laps=1, ai=3, win=True)]),
    m(4, 1, 'HIGHWAY SPEED', 'Normal', 800, 'clear', (-5, -5), 'A long high-speed blast. Beat the clock.', ['Reach the finish', 'Before the timer expires'], [race('sprint', ai=0, limit=70)]),
    m(5, 1, 'DRIFT TRAINING', 'Normal', 900, 'cloudy', (4, -3), 'Chain drifts and near-misses to reach the score.', ['Reach 800 drift points', 'Within 75 seconds'], [{'t': 'skill', 'target': 800, 'limit': 75, 'start': [4, -3]}], 'sr'),
    m(6, 2, 'COASTAL SPRINT', 'Normal', 1500, 'tropical', (-5, 6), 'Race 1.8 km along the south road and out onto the Sunset Coast highway.', ['Reach the end of the coastal highway', 'Finish 1st'], [race('coast', ai=3, win=True)]),
    m(7, 2, 'TRAFFIC CHALLENGE', 'Hard', 1400, 'clear', (4, 4), 'Weave through traffic. You may touch at most one car.', ['Complete the route in time', 'At most 1 traffic collision'], [race('deliver', ai=0, limit=95, maxTraffic=1)]),
    m(8, 2, 'NIGHT CHALLENGE', 'Hard', 1600, 'night', (2, 2), 'Two laps of the city after dark.', ['Finish 1st in a 2-lap night race'], [race('circuit', laps=2, ai=3, win=True, skill=1.03)]),
    m(9, 2, 'RIVAL CREW', 'Hard', 1800, 'clear', (0, -5), 'Beat the crew: three tuned rivals, two laps.', ['Finish 1st against the crew'], [race('circuit', laps=2, ai=3, win=True, skill=1.08)]),
    m(10, 2, 'MOUNTAIN RUN', 'Hard', 2000, 'mountain', (-3, -3), 'Neon Bay has no mountains yet: this is a punishing 2.6 km switchback route through the city in mountain mist.', ['Finish the switchback route', 'Within the time limit'], [race('snake', ai=2, limit=150)], 'nv'),
    m(11, 3, 'POLICE PURSUIT', 'Hard', 2200, 'night', (-1, 1), 'Shake the pursuit, then reach the safehouse.', ['Lose the police (210 m away for 6 s)', 'Reach the safehouse', 'Do not get busted'], [{'t': 'police', 'safehouse': [-4, 4]}]),
    m(12, 3, 'INDUSTRIAL DRIFT', 'Hard', 2300, 'cloudy', (4, -4), 'Drift competition in the industrial port district.', ['Reach 1800 drift points', 'Within 80 seconds'], [{'t': 'skill', 'target': 1800, 'limit': 80, 'start': [4, -4]}]),
    m(13, 3, 'AIRPORT DRAG', 'Hard', 2400, 'clear', (-5, 4), 'Drag race on the longest straight in Neon Bay (a runway stand-in) against three opponents.', ['Win the drag race'], [race('drag', ai=3, win=True, skill=1.05)]),
    m(14, 3, 'DAMAGE CONTROL', 'Hard', 2500, 'clear', (3, -1), 'Win the race without wrecking the car.', ['Finish 1st', 'Keep vehicle health above 60%'], [race('sprint', ai=2, win=True, minHp=60)]),
    m(15, 3, 'CHAMPIONSHIP QUALIFIER', 'Hard', 3000, 'clear', (-4, 0), 'Three laps. Win to qualify.', ['Win a 3-lap circuit race'], [race('circuit', laps=3, ai=3, win=True, skill=1.08)], 'hz'),
    m(16, 4, 'HIGHWAY PURSUIT', 'Elite', 3500, 'clear', (3, 3), 'Finish the highway race while the police hunt you.', ['Finish the route', 'Do not get busted'], [race('sprint', ai=2, cops=True)]),
    m(17, 4, 'STORM RACER', 'Elite', 3800, 'thunder', (1, 4), 'Two laps in a thunderstorm. Grip is low.', ['Finish 1st in the storm'], [race('circuit', laps=2, ai=3, win=True, skill=1.05)]),
    m(18, 4, 'ELITE RIVAL', 'Elite', 4200, 'clear', (-5, -1), 'A single, very fast rival.', ['Beat the elite rival'], [race('sprint', ai=1, win=True, skill=1.2)]),
    m(19, 4, 'SURVIVAL CHAMPIONSHIP', 'Elite', 4800, 'lightrain', (2, -5), 'Three stages in the rain. Do not destroy the car.', ['Finish all 3 stages', 'Never destroy the vehicle'], [race('circuit', laps=1, ai=3), race('sprint', ai=3), race('coast', ai=3)]),
    m(20, 4, 'APEX FINAL', 'Elite', 8000, 'clear', (5, 5), 'Defeat the final crews and become the Neon Bay champion.', ['Win all four stages'], [race('circuit', laps=1, ai=3, win=True, skill=1.15), race('sprint', ai=3, win=True, skill=1.18), race('coast', ai=3, win=True, skill=1.2), race('drag', ai=2, win=True, skill=1.2)]),
]
BY_ID = {x['id']: x for x in MISSIONS}
