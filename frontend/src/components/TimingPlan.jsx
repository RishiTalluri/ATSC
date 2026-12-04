import { Pause, Play, RotateCcw } from 'lucide-react'
import { COLORS, DIR_META } from '../constants.js'

const YELLOW_SECONDS = 3

export default function TimingPlan({
  timing,
  phases,
  simTick,
  simRunning,
  onToggleSim,
  onResetSim,
}) {
  if (!timing?.cycle_plan) return null
  const { cycle_plan, total_cycle_time } = timing
  const progressPct = total_cycle_time > 0 ? Math.min(100, (simTick / total_cycle_time) * 100) : 0

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: COLORS.bgCard,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <div>
          <span
            className="text-[10px] font-bold uppercase tracking-[0.15em]"
            style={{ color: COLORS.textMuted }}
          >
            Signal Timing Plan & Cycle Simulation
          </span>
          <div className="text-xs mt-0.5" style={{ color: COLORS.textDim }}>
            Full cycle: <span className="font-mono font-bold" style={{ color: COLORS.textPrimary }}>{total_cycle_time}s</span>
            {' · '}Elapsed sim: <span className="font-mono font-bold" style={{ color: COLORS.aqua }}>{simTick}s</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSim}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            style={{
              background: simRunning ? `${COLORS.plum}35` : `${COLORS.aqua}18`,
              border: `1px solid ${simRunning ? `${COLORS.plum}80` : `${COLORS.aqua}50`}`,
              color: simRunning ? COLORS.textPrimary : COLORS.aqua,
            }}
          >
            {simRunning ? <Pause size={12} /> : <Play size={12} />}
            {simRunning ? 'Pause Sim' : 'Simulate Cycle'}
          </button>
          <button
            type="button"
            onClick={onResetSim}
            title="Reset cycle playback"
            className="p-1.5 rounded-lg cursor-pointer"
            style={{
              background: COLORS.bgCardAlt,
              border: `1px solid ${COLORS.border}`,
              color: COLORS.textMuted,
            }}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {/* Timeline bar with playhead */}
      <div className="mb-5">
        <div className="relative flex h-9 rounded-lg overflow-hidden gap-0.5">
          {cycle_plan.map((step, i) => {
            const color = phases[step.phase]?.color || COLORS.aqua
            return (
              <div key={i} className="flex" style={{ flex: step.green_time + YELLOW_SECONDS + 2 }}>
                <div
                  className="flex items-center justify-center px-1.5"
                  style={{
                    flex: step.green_time,
                    background: i === 0 ? color : `${color}55`,
                  }}
                >
                  <span
                    className="text-[10px] font-extrabold whitespace-nowrap truncate"
                    style={{ color: i === 0 ? COLORS.blackberry : 'rgba(15,10,18,0.85)' }}
                  >
                    {step.label} · {step.green_time}s
                  </span>
                </div>
                <div style={{ flex: YELLOW_SECONDS, background: `${COLORS.amber}cc` }} />
                <div style={{ flex: 2, background: `${COLORS.coral}66` }} />
              </div>
            )
          })}

          {simTick > 0 && (
            <div
              className="absolute top-0 bottom-0 w-0.5 pointer-events-none transition-all duration-300"
              style={{
                left: `${progressPct}%`,
                background: '#ffffff',
                boxShadow: '0 0 8px #ffffff',
              }}
            />
          )}
        </div>

        <div className="flex flex-wrap gap-4 mt-2 text-[10px]" style={{ color: COLORS.textDim }}>
          {[
            [COLORS.aqua, 'Green (active)'],
            [`${COLORS.lavender}66`, 'Green (queued)'],
            [`${COLORS.amber}cc`, 'Yellow 3s'],
            [`${COLORS.coral}66`, 'All-red 2s'],
          ].map(([bg, lbl]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: bg }} />
              <span>{lbl}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Phase cards */}
      <div className="flex flex-col gap-2.5">
        {cycle_plan.map((step, i) => {
          const color = phases[step.phase]?.color || COLORS.aqua
          const isFirst = i === 0
          return (
            <div
              key={i}
              className="rounded-xl p-3.5"
              style={{
                background: isFirst ? `${color}0f` : COLORS.bgCardAlt,
                border: `1px solid ${isFirst ? `${color}45` : COLORS.border}`,
              }}
            >
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: color, boxShadow: isFirst ? `0 0 8px ${color}` : 'none' }}
                />
                <span
                  className="text-xs font-extrabold"
                  style={{ color: isFirst ? COLORS.textPrimary : COLORS.textMuted }}
                >
                  {step.label}
                </span>
                {isFirst && (
                  <span
                    className="text-[9px] px-2 py-0.5 rounded-full font-extrabold tracking-wider"
                    style={{
                      background: `${color}22`,
                      color,
                      border: `1px solid ${color}50`,
                    }}
                  >
                    NEXT GREEN
                  </span>
                )}
                <div className="ml-auto flex items-center gap-3">
                  <span
                    className="text-lg font-black font-mono"
                    style={{ color: isFirst ? color : COLORS.textMuted }}
                  >
                    {step.green_time}s
                  </span>
                  <span className="text-[10px] font-mono" style={{ color: COLORS.textDim }}>
                    {step.green_start}s → {step.phase_end}s
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(step.serving_lanes).map(([lid, info]) => {
                  const dirKey = lid.replace('_in_1', '').replace('_', ' ')
                  const dirTitle = dirKey.charAt(0).toUpperCase() + dirKey.slice(1)
                  const laneColor = DIR_META[dirTitle]?.color || color
                  const fillPct = step.green_time > 0 ? Math.min(100, (info.clearance_time / step.green_time) * 100) : 0

                  return (
                    <div
                      key={lid}
                      className="rounded-lg p-3"
                      style={{
                        background: COLORS.bg,
                        border: `1px solid ${info.will_clear ? `${COLORS.celadon}30` : `${COLORS.coral}30`}`,
                      }}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: laneColor }} />
                        <span className="text-[10px] font-bold capitalize" style={{ color: COLORS.textMuted }}>
                          {dirKey} lane
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5 mb-2">
                        <span className="text-2xl font-black font-mono leading-none" style={{ color: COLORS.textPrimary }}>
                          {info.clearance_time}s
                        </span>
                        <span className="text-[10px]" style={{ color: COLORS.textDim }}>
                          to clear {info.queue} vehicle{info.queue !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="h-1 rounded-full mb-1" style={{ background: COLORS.border }}>
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${fillPct}%`,
                            background: info.will_clear ? COLORS.celadon : COLORS.coral,
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[9px] mb-1" style={{ color: COLORS.textDim }}>
                        <span>{fillPct.toFixed(0)}% of green used</span>
                        <span>{step.green_time}s avail.</span>
                      </div>
                      <div
                        className="text-[10px] font-bold"
                        style={{ color: info.will_clear ? COLORS.celadon : COLORS.coral }}
                      >
                        {info.will_clear ? '✓ Queue fully clears' : '⚠ Partial — vehicles remain'}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
