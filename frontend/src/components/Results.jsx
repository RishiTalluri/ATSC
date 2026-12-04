import { useEffect, useState } from 'react'
import { Activity, AlertTriangle, RotateCcw, Timer } from 'lucide-react'
import { COLORS, DETECTOR_BADGES, DIR_META } from '../constants.js'
import IntersectionView from './IntersectionView.jsx'
import TimingPlan from './TimingPlan.jsx'

export default function Results({ result, lanes, phases, onReset }) {
  const { lane_results = [], decision, detector_mode, inference_ms } = result
  const [simTick, setSimTick] = useState(0)
  const [simRunning, setSimRunning] = useState(false)

  const timing = decision?.timing
  const totalCycle = timing?.total_cycle_time || 0

  useEffect(() => {
    setSimTick(0)
    setSimRunning(false)
  }, [result])

  useEffect(() => {
    if (!simRunning || !totalCycle) return undefined
    const id = setInterval(() => {
      setSimTick(prev => (prev + 1 >= totalCycle ? 0 : prev + 1))
    }, 1000)
    return () => clearInterval(id)
  }, [simRunning, totalCycle])

  if (!decision) return null

  const recPhase = phases[decision.recommended_phase]
  const laneMap = Object.fromEntries(lane_results.map(r => [r.lane_id, r]))
  const badge = DETECTOR_BADGES[detector_mode] || {
    label: detector_mode || 'Signal API',
    color: COLORS.celadon,
  }

  // Derive active phase & light state for the live IntersectionView during playback
  let activePhaseIdx = decision.recommended_phase
  let activeSignalState = 'green'
  let activePhaseLabel = decision.phase_label

  if (simTick > 0 && timing?.cycle_plan) {
    const step = timing.cycle_plan.find(s => simTick >= s.green_start && simTick < s.phase_end)
    if (step) {
      activePhaseIdx = step.phase
      activePhaseLabel = step.label
      if (simTick < step.green_end) activeSignalState = 'green'
      else if (simTick < step.yellow_end) activeSignalState = 'yellow'
      else activeSignalState = 'all-red'
    }
  }

  const queueMap = Object.fromEntries(
    lanes.map(l => [
      l.id,
      laneMap[l.id]?.queue_length ?? decision?.reasoning?.lane_queues?.[l.id] ?? 0,
    ])
  )

  return (
    <div className="mt-8 space-y-5 animate-[fadeUp_0.35s_ease]">
      {/* Header strip */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <span
          className="text-[11px] font-extrabold uppercase tracking-[0.15em]"
          style={{ color: COLORS.textMuted }}
        >
          Signal Optimization Output
        </span>
        <div className="flex items-center gap-2.5 flex-wrap">
          {inference_ms != null && (
            <span
              className="text-[11px] font-mono px-2.5 py-1 rounded-full flex items-center gap-1"
              style={{
                background: COLORS.bgCard,
                border: `1px solid ${COLORS.border}`,
                color: COLORS.textMuted,
              }}
            >
              <Timer size={11} style={{ color: COLORS.aqua }} />
              {inference_ms} ms
            </span>
          )}
          <span
            className="text-[11px] px-2.5 py-1 rounded-full font-bold"
            style={{
              background: `${badge.color}18`,
              border: `1px solid ${badge.color}40`,
              color: badge.color,
            }}
          >
            ● {badge.label}
          </span>
          <button
            type="button"
            onClick={onReset}
            className="text-xs flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer"
            style={{
              background: COLORS.bgCard,
              border: `1px solid ${COLORS.border}`,
              color: COLORS.textMuted,
            }}
          >
            <RotateCcw size={11} /> Reset
          </button>
        </div>
      </div>

      {/* Recommended Phase Hero Card */}
      {recPhase && (
        <div
          className="rounded-2xl p-6 flex items-center gap-5 flex-wrap"
          style={{
            background: `linear-gradient(135deg, ${COLORS.plum}24, ${COLORS.blackberry}88)`,
            border: `1px solid ${recPhase.color}45`,
            boxShadow: `0 0 45px ${recPhase.color}15`,
          }}
        >
          <div className="relative w-14 h-14 shrink-0">
            <div
              className="absolute inset-0 rounded-full"
              style={{ background: `${recPhase.color}20`, border: `2px solid ${recPhase.color}55` }}
            />
            <div
              className="absolute inset-2.5 rounded-full animate-pulse"
              style={{ background: recPhase.color, boxShadow: `0 0 18px ${recPhase.color}` }}
            />
          </div>

          <div className="flex-1 min-w-[220px]">
            <div
              className="text-[10px] font-bold uppercase tracking-[0.14em] mb-1"
              style={{ color: COLORS.textMuted }}
            >
              Recommended Next Green
            </div>
            <div className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: COLORS.textPrimary }}>
              {decision.phase_label}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-4">
              {Object.entries(decision.phase_pressures || {}).map(([idx, score]) => {
                const p = phases[parseInt(idx, 10)]
                const win = parseInt(idx, 10) === decision.recommended_phase
                const penalty = decision.elapsed_penalties?.[idx]
                return (
                  <div key={idx} className="flex items-center gap-1.5 text-xs">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: p?.color || COLORS.celadon }} />
                    <span style={{ color: win ? COLORS.textPrimary : COLORS.textDim }}>
                      {p?.label}:{' '}
                      <strong className="font-mono" style={{ color: win ? p?.color : COLORS.textMuted }}>
                        {score}
                      </strong>
                      {penalty > 0 && (
                        <span className="text-[10px] ml-1" style={{ color: COLORS.coral }}>
                          (-{penalty} penalty)
                        </span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>

            {decision?.reasoning?.elapsed_penalty_applied && (
              <div
                className="mt-2.5 text-[11px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5"
                style={{
                  color: COLORS.amber,
                  background: `${COLORS.amber}14`,
                  border: `1px solid ${COLORS.amber}35`,
                }}
              >
                <Activity size={12} />
                {decision.reasoning.note}
              </div>
            )}
          </div>

          {timing && (
            <div className="text-right shrink-0">
              <div
                className="text-[10px] uppercase tracking-[0.12em] font-bold mb-0.5"
                style={{ color: COLORS.textMuted }}
              >
                Green Duration
              </div>
              <div
                className="text-5xl font-black font-mono leading-none tracking-tighter"
                style={{ color: recPhase.color }}
              >
                {timing.recommended_green_time}s
              </div>
              <div className="text-[11px] mt-1 font-mono" style={{ color: COLORS.textDim }}>
                full cycle: {timing.total_cycle_time}s
              </div>
            </div>
          )}
        </div>
      )}

      {/* Intersection Topology + Timing Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 flex">
          <div className="w-full">
            <IntersectionView
              recommendedPhase={activePhaseIdx}
              signalState={activeSignalState}
              queues={queueMap}
              phaseLabel={activePhaseLabel}
            />
          </div>
        </div>
        <div className="lg:col-span-7">
          {timing && (
            <TimingPlan
              timing={timing}
              phases={phases}
              simTick={simTick}
              simRunning={simRunning}
              onToggleSim={() => setSimRunning(r => !r)}
              onResetSim={() => {
                setSimRunning(false)
                setSimTick(0)
              }}
            />
          )}
        </div>
      </div>

      {/* Per-lane CV telemetry cards (shown when image detection ran) */}
      {lane_results.length > 0 && (
        <div>
          <span
            className="text-[11px] font-extrabold uppercase tracking-[0.15em] block mb-3"
            style={{ color: COLORS.textMuted }}
          >
            Lane Computer Vision Telemetry
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {lanes.map(lane => {
              const r = laneMap[lane.id] || {}
              const color = DIR_META[lane.dir].color
              const isGreen = recPhase?.serving?.includes(lane.id)
              const densityPct = Math.round((r.density ?? 0) * 100)
              const classes = Object.entries(r.class_counts || {})

              return (
                <div
                  key={lane.id}
                  className="rounded-xl p-3.5"
                  style={{
                    background: isGreen ? `${color}0d` : COLORS.bgCard,
                    border: `1px solid ${isGreen ? `${color}48` : COLORS.border}`,
                  }}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ background: color, boxShadow: `0 0 6px ${color}` }}
                    />
                    <span className="text-xs font-extrabold" style={{ color: COLORS.textPrimary }}>
                      {lane.label} Lane
                    </span>
                    {isGreen && (
                      <span
                        className="ml-auto text-[9px] font-extrabold px-2 py-0.5 rounded-full"
                        style={{
                          background: `${color}22`,
                          color,
                          border: `1px solid ${color}45`,
                        }}
                      >
                        GREEN
                      </span>
                    )}
                  </div>

                  {r.error ? (
                    <div className="text-xs flex items-center gap-1.5" style={{ color: COLORS.coral }}>
                      <AlertTriangle size={13} />
                      <span>{r.error}</span>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 mb-2.5">
                        {[
                          ['Vehicles', r.vehicle_count ?? 0],
                          ['Queue', r.queue_length ?? 0],
                          ['Stopped', r.stopped_count ?? 0],
                        ].map(([lbl, val]) => (
                          <div
                            key={lbl}
                            className="rounded-lg py-1.5 px-1 text-center"
                            style={{ background: COLORS.bg, border: `1px solid ${COLORS.border}` }}
                          >
                            <div className="text-[8px] uppercase tracking-wider mb-0.5" style={{ color: COLORS.textDim }}>
                              {lbl}
                            </div>
                            <div className="text-lg font-black font-mono" style={{ color: COLORS.textPrimary }}>
                              {val}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mb-2">
                        <div className="flex justify-between text-[10px] mb-1" style={{ color: COLORS.textDim }}>
                          <span>Lane density</span>
                          <span className="font-mono" style={{ color: COLORS.textMuted }}>
                            {densityPct}%
                          </span>
                        </div>
                        <div className="h-1 rounded-full" style={{ background: COLORS.border }}>
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, densityPct)}%`,
                              background: color,
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px]" style={{ color: COLORS.textDim }}>
                        <span>
                          Conf:{' '}
                          <span className="font-mono" style={{ color: COLORS.textMuted }}>
                            {r.confidence != null ? `${(r.confidence * 100).toFixed(0)}%` : '—'}
                          </span>
                        </span>
                        {classes.length > 0 && (
                          <span className="truncate max-w-[130px] font-mono" style={{ color: COLORS.textMuted }}>
                            {classes.map(([k, v]) => `${k}:${v}`).join(' ')}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <details>
        <summary
          className="text-xs cursor-pointer select-none py-1"
          style={{ color: COLORS.textDim }}
        >
          Raw API response JSON
        </summary>
        <pre
          className="mt-2 p-3 rounded-xl text-[10px] overflow-auto max-h-60 font-mono"
          style={{
            background: COLORS.bg,
            border: `1px solid ${COLORS.border}`,
            color: COLORS.textMuted,
          }}
        >
          {JSON.stringify(result, null, 2)}
        </pre>
      </details>
    </div>
  )
}
