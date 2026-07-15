"""pressure.py — Pressure calculation helpers."""


def compute_lane_pressures(lane_order, stopped_counts, phase_pairs):
    pressures = {lid: 0.0 for lid in lane_order}
    for entering_idx, exiting_idx in phase_pairs:
        if entering_idx >= len(lane_order) or exiting_idx >= len(lane_order):
            continue
        lid      = lane_order[entering_idx]
        entering = stopped_counts[entering_idx] if entering_idx < len(stopped_counts) else 0
        exiting  = stopped_counts[exiting_idx]  if exiting_idx  < len(stopped_counts) else 0
        pressures[lid] = float(entering - exiting)
    return pressures
