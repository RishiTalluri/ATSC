import { Sliders, Sparkles } from 'lucide-react'
import { COLORS, DIR_META, LANES } from '../constants.js'

const PRESETS = [
  {
    name: 'School Rush (N/S Heavy)',
    queues: { north_in_1: 18, south_in_1: 12, east_in_1: 2, west_in_1: 3 },
  },
  {
    name: 'Balanced Crossroad',
    queues: { north_in_1: 7, south_in_1: 6, east_in_1: 8, west_in_1: 7 },
  },
  {
    name: 'Starvation Test (E/W Wait)',
    queues: { north_in_1: 8, south_in_1: 5, east_in_1: 6, west_in_1: 5 },
  },
]

export default function QueueSimulator({
  queues,
  onChangeQueue,
  onApplyPreset,
  onRunSimulation,
  loading,
}) {
  return (
    <div
      className="rounded-2xl p-5 mb-6"
      style={{
        background: COLORS.bgCard,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sliders size={14} style={{ color: COLORS.aqua }} />
            <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: COLORS.textPrimary }}>
              Queue-Length Signal Simulator
            </span>
          </div>
          <p className="text-xs mt-1" style={{ color: COLORS.textMuted }}>
            Test the PressLight pressure & anti-starvation controller directly without camera images.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(preset => (
            <button
              key={preset.name}
              type="button"
              onClick={() => onApplyPreset(preset.queues)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all"
              style={{
                background: COLORS.bgCardAlt,
                border: `1px solid ${COLORS.borderHi}`,
                color: COLORS.textMuted,
              }}
            >
              <Sparkles size={10} style={{ color: COLORS.aqua }} />
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {LANES.map(lane => {
          const val = queues[lane.id] ?? 0
          const color = DIR_META[lane.dir].color
          return (
            <div
              key={lane.id}
              className="rounded-xl p-3.5"
              style={{
                background: COLORS.bg,
                border: `1px solid ${COLORS.border}`,
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: COLORS.textPrimary }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: color }} />
                  {lane.label} Queue
                </span>
                <span className="text-lg font-black font-mono" style={{ color }}>
                  {val}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={35}
                value={val}
                onChange={e => onChangeQueue(lane.id, Number(e.target.value))}
                className="w-full cursor-pointer"
                style={{ accentColor: color }}
              />
              <div className="flex justify-between text-[10px] mt-1 font-mono" style={{ color: COLORS.textDim }}>
                <span>0 cars</span>
                <span>~{(val * 2.5).toFixed(0)}s clear</span>
                <span>35</span>
              </div>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={onRunSimulation}
        disabled={loading}
        className="w-full py-3.5 rounded-xl text-sm font-extrabold cursor-pointer transition-all"
        style={{
          background: loading ? COLORS.border : `linear-gradient(135deg, ${COLORS.plum}, ${COLORS.lavender})`,
          color: loading ? COLORS.textDim : COLORS.textPrimary,
          boxShadow: loading ? 'none' : `0 4px 24px ${COLORS.plum}55`,
        }}
      >
        {loading ? 'Computing Signal Plan…' : 'Compute Optimal Signal Plan (/signal)'}
      </button>
    </div>
  )
}
