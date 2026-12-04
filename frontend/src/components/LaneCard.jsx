import { useRef, useState } from 'react'
import { Check, Eye, EyeOff, UploadCloud, X } from 'lucide-react'
import { COLORS, DIR_META } from '../constants.js'

export default function LaneCard({ lane, detectionResult, onUpload, onClear }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [showBoxes, setShowBoxes] = useState(true)

  const color = DIR_META[lane.dir].color
  const detections = detectionResult?.detections || []

  function handleFiles(files) {
    const file = files?.[0]
    if (file) onUpload(lane.id, file)
  }

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={e => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        handleFiles(e.dataTransfer.files)
      }}
      className="rounded-xl overflow-hidden cursor-pointer transition-all"
      style={{
        border: `1px solid ${dragging ? color : lane.file ? `${color}60` : COLORS.border}`,
        background: dragging ? `${color}15` : lane.file ? `${color}08` : COLORS.bgCard,
        boxShadow: lane.file ? `0 0 22px ${color}16` : 'none',
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          handleFiles(e.target.files)
          e.target.value = ''
        }}
      />

      <div
        className="px-3.5 py-2.5 flex items-center gap-2"
        style={{ borderBottom: `1px solid ${lane.file ? `${color}30` : COLORS.border}` }}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ background: color, boxShadow: lane.file ? `0 0 8px ${color}` : 'none' }}
        />
        <span
          className="text-xs font-bold"
          style={{ color: lane.file ? COLORS.textPrimary : COLORS.textMuted }}
        >
          {lane.label} Lane
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          {detections.length > 0 && (
            <button
              type="button"
              title={showBoxes ? 'Hide detection boxes' : 'Show detection boxes'}
              onClick={e => {
                e.stopPropagation()
                setShowBoxes(v => !v)
              }}
              className="p-1 rounded-md transition-colors"
              style={{
                background: showBoxes ? `${color}22` : COLORS.bg,
                color: showBoxes ? color : COLORS.textDim,
              }}
            >
              {showBoxes ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
          )}
          {lane.file ? (
            <>
              <span
                className="text-[10px] font-bold flex items-center gap-0.5 px-1.5 py-0.5 rounded-full"
                style={{ background: `${color}1f`, color }}
              >
                <Check size={10} /> Ready
              </span>
              <button
                type="button"
                title="Remove image"
                onClick={e => {
                  e.stopPropagation()
                  onClear(lane.id)
                }}
                className="p-0.5 rounded hover:opacity-80"
                style={{ color: COLORS.textMuted }}
              >
                <X size={13} />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {lane.url ? (
        <div className="relative h-36 bg-black/40">
          <img
            src={lane.url}
            alt={`${lane.label} lane feed`}
            className="w-full h-full object-fill block"
          />

          {showBoxes && detections.length > 0 && (
            <div className="absolute inset-0 pointer-events-none">
              {detections.map((d, idx) => {
                const [x1, y1, x2, y2] = d.bbox
                return (
                  <div
                    key={idx}
                    style={{
                      position: 'absolute',
                      left: `${x1 * 100}%`,
                      top: `${y1 * 100}%`,
                      width: `${Math.max(1, (x2 - x1) * 100)}%`,
                      height: `${Math.max(1, (y2 - y1) * 100)}%`,
                      border: `1.5px solid ${color}`,
                      background: `${color}18`,
                      borderRadius: 2,
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: -13,
                        left: -1,
                        fontSize: 8,
                        fontWeight: 700,
                        padding: '0 3px',
                        borderRadius: 2,
                        background: color,
                        color: COLORS.blackberry,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {d.class}
                    </span>
                  </div>
                )
              })}
            </div>
          )}

          <div
            className="absolute inset-x-0 bottom-0 px-2.5 py-1 flex items-center justify-between text-[10px]"
            style={{
              background: 'linear-gradient(to top, rgba(15,10,18,0.85), transparent)',
              color: 'rgba(255,255,255,0.65)',
            }}
          >
            <span className="truncate max-w-[140px]">{lane.file?.name}</span>
            <span>Replace</span>
          </div>
        </div>
      ) : (
        <div className="h-36 flex flex-col items-center justify-center gap-1.5 px-4 text-center">
          <UploadCloud size={22} style={{ color: dragging ? color : COLORS.textDim }} />
          <span className="text-xs font-medium" style={{ color: COLORS.textMuted }}>
            {dragging ? 'Drop camera image' : 'Click or drop image'}
          </span>
          <span className="text-[10px]" style={{ color: COLORS.textDim }}>
            JPG / PNG overhead lane snapshot
          </span>
        </div>
      )}
    </div>
  )
}
