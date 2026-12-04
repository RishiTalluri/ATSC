import { COLORS, DIR_META } from '../constants.js'

/**
 * Interactive 4-way intersection schematic visualizing active green/yellow/red
 * signal states and queue counts for North, South, East, and West approaches.
 */
export default function IntersectionView({
  recommendedPhase,
  signalState = 'green', // 'green' | 'yellow' | 'all-red'
  queues = {},
  phaseLabel = '',
}) {
  const nsActive = recommendedPhase === 0
  const ewActive = recommendedPhase === 1

  function lightColor(isPhaseActive) {
    if (!isPhaseActive) return COLORS.coral
    if (signalState === 'yellow') return COLORS.amber
    if (signalState === 'all-red') return COLORS.coral
    return COLORS.aqua
  }

  const nsColor = lightColor(nsActive)
  const ewColor = lightColor(ewActive)

  const q = {
    north: queues.north_in_1 ?? 0,
    south: queues.south_in_1 ?? 0,
    east:  queues.east_in_1  ?? 0,
    west:  queues.west_in_1  ?? 0,
  }

  return (
    <div
      className="rounded-2xl p-4 flex flex-col items-center justify-between"
      style={{
        background: COLORS.bgCard,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      <div className="w-full flex items-center justify-between mb-3">
        <span
          className="text-[10px] font-bold uppercase tracking-[0.15em]"
          style={{ color: COLORS.textMuted }}
        >
          4-Way Intersection Topology
        </span>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
          style={{
            background: `${signalState === 'green' ? COLORS.aqua : signalState === 'yellow' ? COLORS.amber : COLORS.coral}20`,
            color: signalState === 'green' ? COLORS.aqua : signalState === 'yellow' ? COLORS.amber : COLORS.coral,
            border: `1px solid ${signalState === 'green' ? COLORS.aqua : signalState === 'yellow' ? COLORS.amber : COLORS.coral}45`,
          }}
        >
          {phaseLabel ? `${phaseLabel} · ${signalState}` : signalState}
        </span>
      </div>

      <svg viewBox="0 0 280 280" className="w-full max-w-[260px] h-auto select-none">
        {/* Background terrain */}
        <rect x="0" y="0" width="280" height="280" rx="16" fill={COLORS.bg} stroke={COLORS.border} />

        {/* Vertical Road (N-S) */}
        <rect x="102" y="10" width="76" height="260" rx="6" fill="#1E1624" />
        {/* Horizontal Road (E-W) */}
        <rect x="10" y="102" width="260" height="76" rx="6" fill="#1E1624" />
        {/* Intersection box */}
        <rect x="102" y="102" width="76" height="76" fill="#251B2D" />

        {/* Lane dividers */}
        <line x1="140" y1="16" x2="140" y2="96" stroke={COLORS.borderHi} strokeDasharray="5 5" strokeWidth="1.5" />
        <line x1="140" y1="184" x2="140" y2="264" stroke={COLORS.borderHi} strokeDasharray="5 5" strokeWidth="1.5" />
        <line x1="16" y1="140" x2="96" y2="140" stroke={COLORS.borderHi} strokeDasharray="5 5" strokeWidth="1.5" />
        <line x1="184" y1="140" x2="264" y2="140" stroke={COLORS.borderHi} strokeDasharray="5 5" strokeWidth="1.5" />

        {/* Stop lines */}
        <line x1="104" y1="100" x2="176" y2="100" stroke={nsColor} strokeWidth="2.5" strokeOpacity="0.85" />
        <line x1="104" y1="180" x2="176" y2="180" stroke={nsColor} strokeWidth="2.5" strokeOpacity="0.85" />
        <line x1="100" y1="104" x2="100" y2="176" stroke={ewColor} strokeWidth="2.5" strokeOpacity="0.85" />
        <line x1="180" y1="104" x2="180" y2="176" stroke={ewColor} strokeWidth="2.5" strokeOpacity="0.85" />

        {/* Active flow arrows */}
        {nsActive && signalState === 'green' && (
          <g stroke={COLORS.aqua} strokeWidth="2" fill="none" opacity="0.75">
            <path d="M122 86 L122 194" strokeDasharray="4 4" />
            <path d="M158 194 L158 86" strokeDasharray="4 4" />
          </g>
        )}
        {ewActive && signalState === 'green' && (
          <g stroke={COLORS.lavender} strokeWidth="2" fill="none" opacity="0.8">
            <path d="M86 158 L194 158" strokeDasharray="4 4" />
            <path d="M194 122 L86 122" strokeDasharray="4 4" />
          </g>
        )}

        {/* Signal heads */}
        <circle cx="102" cy="96" r="6" fill={nsColor} />
        <circle cx="178" cy="184" r="6" fill={nsColor} />
        <circle cx="96" cy="178" r="6" fill={ewColor} />
        <circle cx="184" cy="102" r="6" fill={ewColor} />

        {/* Queue badges */}
        <ApproachBadge x={140} y={42} label="N" count={q.north} color={DIR_META.North.color} active={nsActive && signalState === 'green'} />
        <ApproachBadge x={140} y={238} label="S" count={q.south} color={DIR_META.South.color} active={nsActive && signalState === 'green'} />
        <ApproachBadge x={238} y={140} label="E" count={q.east}  color={DIR_META.East.color}  active={ewActive && signalState === 'green'} />
        <ApproachBadge x={42}  y={140} label="W" count={q.west}  color={DIR_META.West.color}  active={ewActive && signalState === 'green'} />
      </svg>

      <div className="w-full flex items-center justify-center gap-4 mt-3 text-[10px]" style={{ color: COLORS.textDim }}>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: COLORS.aqua }} />
          Go
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: COLORS.amber }} />
          Yellow (3s)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: COLORS.coral }} />
          Stop
        </span>
      </div>
    </div>
  )
}

function ApproachBadge({ x, y, label, count, color, active }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        x="-26"
        y="-15"
        width="52"
        height="30"
        rx="8"
        fill={COLORS.bgCard}
        stroke={active ? color : COLORS.borderHi}
        strokeWidth={active ? 1.8 : 1}
      />
      <text
        x="0"
        y="-2"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fill={color}
      >
        {label} QUEUE
      </text>
      <text
        x="0"
        y="10"
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        fontFamily="monospace"
        fill={COLORS.textPrimary}
      >
        {count}
      </text>
    </g>
  )
}
