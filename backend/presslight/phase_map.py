"""
phase_map.py — Phase definitions and movement conflict matrix.

Standard 4-way intersection logic:
  - N+S run together (opposite approaches, parallel paths, no crossing)
  - E+W run together (same reason)
  - Running all 4 individually wastes ~50s per cycle vs paired phases

Cycle time comparison:
  Individual:  N(30) + S(40) + E(20) + W(25) = 115s
  Paired:      max(N,S)(40) + max(E,W)(25)   =  65s  ← 43% faster
"""


def get_phase_label(phase_idx: int, phases: list) -> str:
    if phase_idx < len(phases):
        return phases[phase_idx].get("label", f"Phase {phase_idx}")
    return f"Phase {phase_idx}"


def get_competing_phases(phases: list) -> list:
    return [(i, j) for i in range(len(phases)) for j in range(i + 1, len(phases))]


# Conflict matrix — True means movements CANNOT run at the same time
CONFLICT_MATRIX = {
    ("north_straight", "south_straight"): False,  # opposite = parallel = safe
    ("east_straight",  "west_straight"):  False,  # opposite = parallel = safe
    ("north_straight", "east_straight"):  True,   # crossing conflict
    ("north_straight", "west_straight"):  True,   # crossing conflict
    ("south_straight", "east_straight"):  True,   # crossing conflict
    ("south_straight", "west_straight"):  True,   # crossing conflict
}


def movements_conflict(m1: str, m2: str) -> bool:
    return CONFLICT_MATRIX.get(tuple(sorted([m1, m2])), False)


DEFAULT_4WAY_CONFIG = {
    "lane_order": ["north_in_1", "south_in_1", "east_in_1", "west_in_1"],
    "phase_pairs": [(0, 1), (1, 0), (2, 3), (3, 2)],
    "phases": [
        {
            "index": 0,
            "label": "North–South Green",
            "serving_lanes": ["north_in_1", "south_in_1"],
            "movements": ["north_straight", "south_straight"],
            "color": "#97EAD2",
        },
        {
            "index": 1,
            "label": "East–West Green",
            "serving_lanes": ["east_in_1", "west_in_1"],
            "movements": ["east_straight", "west_straight"],
            "color": "#816E94",
        },
    ],
}
