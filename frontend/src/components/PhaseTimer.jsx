import { Clock, Pause, Play, RotateCcw } from 'lucide-react'
import { COLORS } from '../constants.js'

export default function PhaseTimer({
  phases,
  phase,
  elapsed,
  ticking,
  onPhaseChange,
  onToggle,
  onReset,
}) {
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')

  return (
    <div
      className="rounded-2xl p-4 min-w-[240px]"
      style={{
        background: COLORS.bgCard,
        border: `1px solid ${COLORS.border}`,
        boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
      }}
    >
      <div className="flex items-center justify-between mb-2.5">
        <span
          className="text-[10px] font-bold uppercase tracking-[0.15em] flex items-center gap-1.5"
          style={{ color: COLORS.textDim }}
        >
          <Clock size={11} />
          Current Active Phase
        </span>
        <span
          className="text-[10px] font-mono"
          style={{ color: elapsed > 15 ? COLORS.amber : COLORS.textDim }}
        >
          {elapsed > 15 ? 'Penalty active' : 'Grace <15s'}
        </span>
      </div>

      <div className="flex gap-1.5 mb-3">
        {phases.map(p => {
          const active = phase === p.index
          return (
            <button
              key={p.index}
              type="button"
              onClick={() => onPhaseChange(p.index)}
              className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
              style={{
                background: active ? `${p.color}22` : 'transparent',
                border: `1px solid ${active ? `${p.color}85` : COLORS.border}`,
                color: active ? p.color : COLORS.textDim,
              }}
            >
              {p.label}
            </button>
          )
        })}
      </div>

      <div className="text-center mb-3">
        <span
          className="text-4xl font-black font-mono tracking-wider"
          style={{ color: ticking ? COLORS.aqua : COLORS.textMuted }}
        >
          {mm}:{ss}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          style={{
            background: ticking ? `${COLORS.plum}35` : COLORS.bgCardAlt,
            border: `1px solid ${ticking ? `${COLORS.plum}80` : COLORS.border}`,
            color: ticking ? COLORS.aqua : COLORS.textMuted,
          }}
        >
          {ticking ? <Pause size={13} /> : <Play size={13} />}
          {ticking ? 'Pause' : 'Start Timer'}
        </button>
        <button
          type="button"
          onClick={onReset}
          title="Reset phase timer"
          className="py-1.5 px-3 rounded-lg text-xs flex items-center justify-center transition-all cursor-pointer"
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
  )
}
