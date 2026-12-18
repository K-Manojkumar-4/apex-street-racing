"""Vehicle configuration (single source of truth; the browser fetches it from /api/vehicles)."""
VEHICLES = [
    {'id': 'vx', 'name': 'Viper VX-9', 'acc': 22, 'top': 62, 'grip': 6.5, 'brake': 42, 'nit': 80, 'cost': 0, 'color': '#e8231a'},
    {'id': 'ky', 'name': 'Kyro GT', 'acc': 25, 'top': 57, 'grip': 7.5, 'brake': 46, 'nit': 70, 'cost': 0, 'color': '#2a6df4'},
    {'id': 'sr', 'name': 'Solace R', 'acc': 20, 'top': 69, 'grip': 5.5, 'brake': 38, 'nit': 100, 'cost': 3000, 'color': '#f2b705'},
    {'id': 'nv', 'name': 'Nova Drift', 'acc': 24, 'top': 60, 'grip': 4.6, 'brake': 40, 'nit': 90, 'cost': 4500, 'color': '#9b30ff'},
    {'id': 'hz', 'name': 'Haze Apex', 'acc': 28, 'top': 73, 'grip': 6, 'brake': 48, 'nit': 120, 'cost': 8000, 'color': '#18c7a0'},
]
VEHICLE_IDS = {v['id'] for v in VEHICLES}
