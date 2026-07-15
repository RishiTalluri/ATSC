"""state_builder.py — Assemble PressLight state from CV outputs."""


def build_presslight_state(lane_order, vehicle_counts, queue_lengths,
                            stopped_counts, current_phase, elapsed_time):
    n = len(lane_order)

    def pad(lst, default=0):
        lst = list(lst)
        return lst + [default] * (n - len(lst))

    vehicle_counts = pad(vehicle_counts)
    queue_lengths  = pad(queue_lengths)
    stopped_counts = pad(stopped_counts)

    # Pressure = queue in this lane minus queue in opposite lane
    pressure = []
    for i in range(n):
        paired = (i + n // 2) % n
        pressure.append(queue_lengths[i] - queue_lengths[paired])

    return {
        "cur_phase":                          current_phase,
        "time_this_phase":                    elapsed_time,
        "lane_order":                         lane_order,
        "lane_num_vehicle":                   vehicle_counts,
        "lane_num_vehicle_been_stopped_thres1": stopped_counts,
        "queue_lengths":                      queue_lengths,
        "pressure":                           pressure,
    }
