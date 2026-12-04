export const COLORS = {
  aqua:        '#97EAD2',
  celadon:     '#8CC7A1',
  lavender:    '#9D87B5',
  plum:        '#74226C',
  blackberry:  '#4B2142',
  amber:       '#F5A623',
  coral:       '#F87171',
  bg:          '#0F0A12',
  bgCard:      '#19101E',
  bgCardAlt:   '#140C18',
  border:      '#2E1F38',
  borderHi:    '#432B52',
  textPrimary: '#EEF6F1',
  textMuted:   '#A28CB2',
  textDim:     '#655075',
}

export const DIR_META = {
  North: { color: COLORS.aqua,     short: 'N' },
  South: { color: COLORS.celadon,  short: 'S' },
  East:  { color: COLORS.lavender, short: 'E' },
  West:  { color: '#C892D4',       short: 'W' },
}

export const PHASES = [
  { index: 0, label: 'North – South', serving: ['north_in_1', 'south_in_1'], color: COLORS.aqua },
  { index: 1, label: 'East – West',   serving: ['east_in_1',  'west_in_1'],  color: COLORS.lavender },
]

export const LANES = [
  { id: 'north_in_1', dir: 'North', label: 'North' },
  { id: 'south_in_1', dir: 'South', label: 'South' },
  { id: 'east_in_1',  dir: 'East',  label: 'East'  },
  { id: 'west_in_1',  dir: 'West',  label: 'West'  },
]

export const INTERSECTION_CONFIG = {
  lane_order: LANES.map(l => l.id),
  phases: PHASES.map(p => ({
    index: p.index,
    label: p.label,
    serving_lanes: p.serving,
    color: p.color,
  })),
  phase_pairs: [[0, 1], [1, 0], [2, 3], [3, 2]],
}

export const DETECTOR_BADGES = {
  custom:    { label: 'UA-DETRAC 99.4% mAP', color: COLORS.aqua },
  roboflow:  { label: 'Roboflow Cloud API',  color: COLORS.celadon },
  yolov8s:   { label: 'YOLOv8s Generic',     color: COLORS.lavender },
  heuristic: { label: 'OpenCV Heuristic',    color: COLORS.coral },
}
