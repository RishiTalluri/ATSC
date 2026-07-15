"""
agent.py — PressLight pressure agent with paired-phase timing and elapsed-time awareness.

KEY LOGIC:
  1. Phase scoring = sum of queue lengths in served lanes
  2. Elapsed time penalty: if the current phase has already been green
     for a long time, its score is reduced so the system naturally
     switches to the other direction before starvation occurs.
  3. Green time = max clearance across served lanes (slowest lane wins)
  4. N+S run together, E+W run together — parallel paths, no conflict.

ELAPSED TIME EFFECT:
  If current_phase == candidate_phase AND elapsed_time > MIN_GREEN:
    penalty = (elapsed_time / MAX_GREEN) * base_score * ELAPSED_PENALTY_WEIGHT
    adjusted_score = base_score - penalty

  This means:
  - At t=0:   no penalty, pure queue pressure decides
  - At t=30s: moderate penalty on current phase
  - At t=90s: max penalty — current phase will almost certainly switch
"""

import math
from .phase_map import get_phase_label

MIN_GREEN             = 15
MAX_GREEN             = 90
YELLOW_TIME           = 3
ALL_RED_TIME          = 2
SECONDS_PER_VEHICLE   = 2.5
ELAPSED_PENALTY_WEIGHT = 0.7   # how aggressively to penalise long-running phases


class PressLightAgent:

    def __init__(self, intersection_config: dict):
        self.config = intersection_config
        self.phases = intersection_config.get("phases", [])

    def choose_action(self, state: dict) -> dict:
        lane_order     = self.config.get("lane_order", [])
        queue_lengths  = state.get("queue_lengths", [])
        vehicle_counts = state.get("lane_num_vehicle", [])
        pressure_raw   = state.get("pressure", [])
        current_phase  = state.get("cur_phase", 0)
        elapsed_time   = state.get("time_this_phase", 0)

        lane_queue    = {lid: queue_lengths[i]  if i < len(queue_lengths)  else 0 for i, lid in enumerate(lane_order)}
        lane_vehicles = {lid: vehicle_counts[i] if i < len(vehicle_counts) else 0 for i, lid in enumerate(lane_order)}
        lane_pressure = {lid: pressure_raw[i]   if i < len(pressure_raw)   else 0 for i, lid in enumerate(lane_order)}

        # ── Base phase scores (queue pressure) ────────────────────────────
        base_scores = {}
        for idx, phase in enumerate(self.phases):
            score = sum(lane_queue.get(lid, 0) for lid in phase.get("serving_lanes", []))
            base_scores[idx] = round(float(score), 3)

        # ── Elapsed time penalty on current phase ─────────────────────────
        # As the current phase runs longer, its score is penalised so the
        # system naturally rotates even if queues are similar.
        adjusted_scores = {}
        penalty_detail  = {}
        for idx, base in base_scores.items():
            if idx == current_phase and elapsed_time > MIN_GREEN:
                # Penalty grows linearly from 0 at MIN_GREEN to full at MAX_GREEN
                elapsed_fraction = min(1.0, (elapsed_time - MIN_GREEN) / (MAX_GREEN - MIN_GREEN))
                penalty = elapsed_fraction * base * ELAPSED_PENALTY_WEIGHT
                adjusted = max(0.0, round(base - penalty, 3))
                penalty_detail[idx] = round(penalty, 3)
            else:
                adjusted = base
                penalty_detail[idx] = 0.0
            adjusted_scores[idx] = adjusted

        best_phase = max(adjusted_scores, key=adjusted_scores.get) if adjusted_scores else 0
        best_score = adjusted_scores.get(best_phase, 0.0)

        # ── Green time per phase ───────────────────────────────────────────
        phase_timings = {}
        for idx, phase in enumerate(self.phases):
            serving       = phase.get("serving_lanes", [])
            max_clearance = max((lane_queue.get(lid, 0) * SECONDS_PER_VEHICLE for lid in serving), default=0)
            green_time    = int(max(MIN_GREEN, min(MAX_GREEN, math.ceil(max_clearance))))

            lane_detail = {}
            for lid in serving:
                q = lane_queue.get(lid, 0)
                t = math.ceil(q * SECONDS_PER_VEHICLE)
                lane_detail[lid] = {
                    "queue":          q,
                    "clearance_time": t,
                    "will_clear":     t <= green_time,
                }

            phase_timings[idx] = {
                "phase_label":   get_phase_label(idx, self.phases),
                "green_time":    green_time,
                "yellow_time":   YELLOW_TIME,
                "all_red_time":  ALL_RED_TIME,
                "total_cycle":   green_time + YELLOW_TIME + ALL_RED_TIME,
                "serving_lanes": lane_detail,
            }

        # ── Cycle plan ─────────────────────────────────────────────────────
        phase_order = [best_phase] + [i for i in range(len(self.phases)) if i != best_phase]
        cycle_plan, cursor = [], 0
        for idx in phase_order:
            t = phase_timings[idx]
            cycle_plan.append({
                "phase":         idx,
                "label":         t["phase_label"],
                "green_start":   cursor,
                "green_end":     cursor + t["green_time"],
                "yellow_end":    cursor + t["green_time"] + YELLOW_TIME,
                "phase_end":     cursor + t["total_cycle"],
                "green_time":    t["green_time"],
                "serving_lanes": t["serving_lanes"],
            })
            cursor += t["total_cycle"]

        return {
            "recommended_phase": best_phase,
            "phase_label":       get_phase_label(best_phase, self.phases),
            "pressure_score":    best_score,
            "phase_pressures":   {str(k): v for k, v in adjusted_scores.items()},
            "base_pressures":    {str(k): v for k, v in base_scores.items()},
            "elapsed_penalties": {str(k): v for k, v in penalty_detail.items()},

            "timing": {
                "recommended_green_time": phase_timings[best_phase]["green_time"],
                "yellow_time":            YELLOW_TIME,
                "all_red_time":           ALL_RED_TIME,
                "total_cycle_time":       cursor,
                "phase_timings":          {str(k): v for k, v in phase_timings.items()},
                "cycle_plan":             cycle_plan,
            },

            "reasoning": {
                "lane_pressures":  lane_pressure,
                "lane_queues":     lane_queue,
                "vehicle_counts":  lane_vehicles,
                "current_phase":   current_phase,
                "elapsed_time":    elapsed_time,
                "elapsed_penalty_applied": penalty_detail.get(current_phase, 0) > 0,
                "note": (
                    f"Phase {current_phase} has been green for {elapsed_time}s. "
                    f"Penalty applied: {penalty_detail.get(current_phase, 0):.1f} points. "
                    if penalty_detail.get(current_phase, 0) > 0
                    else f"No elapsed penalty (elapsed={elapsed_time}s < {MIN_GREEN}s threshold or different phase)."
                ),
            },
        }
