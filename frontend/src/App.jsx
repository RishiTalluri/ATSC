import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Loader2, Play, Server, Sliders } from 'lucide-react'
import { checkHealth, getSignal, runPipeline } from './api.js'
import LaneCard from './components/LaneCard.jsx'
import PhaseTimer from './components/PhaseTimer.jsx'
import QueueSimulator from './components/QueueSimulator.jsx'
import Results from './components/Results.jsx'
import { COLORS, INTERSECTION_CONFIG, LANES, PHASES } from './constants.js'

const INITIAL_LANES = () => LANES.map(l => ({ ...l, file: null, url: null }))
const INITIAL_QUEUES = {
  north_in_1: 12,
  south_in_1: 3,
  east_in_1: 5,
  west_in_1: 4,
}

export default function App() {
  const [mode, setMode] = useState('camera') // 'camera' | 'simulator'
  const [lanes, setLanes] = useState(INITIAL_LANES)
  const [simQueues, setSimQueues] = useState(INITIAL_QUEUES)
  const [phase, setPhase] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [ticking, setTicking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [health, setHealth] = useState({ status: 'checking', label: 'Checking backend…' })

  const lanesRef = useRef(lanes)
  lanesRef.current = lanes
  const abortRef = useRef(null)

  // Check backend health once on mount
  useEffect(() => {
    const controller = new AbortController()
    checkHealth({ signal: controller.signal })
      .then(data => {
        setHealth({
          status: 'online',
          label: data.detector_label || data.detector || 'Connected',
        })
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setHealth({ status: 'offline', label: 'Backend offline (port 8000)' })
        }
      })
    return () => controller.abort()
  }, [])

  // Revoke any active object URLs on unmount
  useEffect(() => {
    return () => {
      lanesRef.current.forEach(l => {
        if (l.url) URL.revokeObjectURL(l.url)
      })
      abortRef.current?.abort()
    }
  }, [])

  // Active phase timer
  useEffect(() => {
    if (!ticking) return undefined
    const id = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => clearInterval(id)
  }, [ticking])

  function uploadLane(id, file) {
    setResult(null)
    setError(null)
    setLanes(prev =>
      prev.map(l => {
        if (l.id !== id) return l
        if (l.url) URL.revokeObjectURL(l.url)
        return { ...l, file, url: URL.createObjectURL(file) }
      })
    )
  }

  function clearLane(id) {
    setResult(null)
    setError(null)
    setLanes(prev =>
      prev.map(l => {
        if (l.id !== id) return l
        if (l.url) URL.revokeObjectURL(l.url)
        return { ...l, file: null, url: null }
      })
    )
  }

  async function analyseCameras() {
    const missing = lanes.filter(l => !l.file)
    if (missing.length) {
      setError(`Upload images for: ${missing.map(l => l.label).join(', ')}`)
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setError(null)
    setLoading(true)
    setTicking(false)

    try {
      const data = await runPipeline({
        lanes: lanes.map(l => ({ lane_id: l.id, imageFile: l.file })),
        intersection_config: INTERSECTION_CONFIG,
        current_phase: phase,
        elapsed_time: elapsed,
        signal: controller.signal,
      })
      setResult(data)
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function runQueueSimulation(customQueues = simQueues) {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setError(null)
    setLoading(true)
    setTicking(false)

    try {
      const lanesPayload = Object.fromEntries(
        Object.entries(customQueues).map(([lid, q]) => [
          lid,
          { vehicle_count: q, queue_length: q, stopped_count: q },
        ])
      )
      const data = await getSignal({
        intersection_config: INTERSECTION_CONFIG,
        lanes: lanesPayload,
        current_phase: phase,
        elapsed_time: elapsed,
        signal: controller.signal,
      })
      setResult({
        ...data,
        lane_results: [],
        detector_mode: 'simulator',
      })
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function resetAll() {
    abortRef.current?.abort()
    lanesRef.current.forEach(l => {
      if (l.url) URL.revokeObjectURL(l.url)
    })
    setLanes(INITIAL_LANES())
    setResult(null)
    setError(null)
    setElapsed(0)
    setTicking(false)
    setPhase(0)
  }

  const uploadCount = lanes.filter(l => l.file).length
  const allUploaded = uploadCount === 4
  const laneResultMap = Object.fromEntries((result?.lane_results || []).map(r => [r.lane_id, r]))

  return (
    <div className="min-h-screen" style={{ background: COLORS.bg, color: COLORS.textPrimary }}>
      {/* Hero Header */}
      <header
        style={{
          background: `linear-gradient(135deg, ${COLORS.blackberry} 0%, ${COLORS.plum}88 42%, ${COLORS.bg} 100%)`,
          borderBottom: `1px solid ${COLORS.border}`,
        }}
      >
        <div className="max-w-5xl mx-auto px-5 py-8 flex items-end justify-between flex-wrap gap-6">
          <div className="space-y-3">
            <div className="flex items-center flex-wrap gap-2.5">
              <div className="flex items-center gap-1.5">
                {[COLORS.plum, COLORS.lavender, COLORS.aqua].map((c, i) => (
                  <span
                    key={i}
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: c, boxShadow: `0 0 10px ${c}` }}
                  />
                ))}
              </div>
              <span
                className="text-[10px] font-bold uppercase tracking-[0.2em]"
                style={{ color: COLORS.textMuted }}
              >
                AI-Powered Signal Control
              </span>
              <span
                className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1.5"
                style={{
                  background: COLORS.bgCard,
                  border: `1px solid ${
                    health.status === 'online'
                      ? `${COLORS.aqua}55`
                      : health.status === 'offline'
                        ? `${COLORS.coral}55`
                        : COLORS.border
                  }`,
                  color:
                    health.status === 'online'
                      ? COLORS.aqua
                      : health.status === 'offline'
                        ? COLORS.coral
                        : COLORS.textMuted,
                }}
              >
                <Server size={10} />
                {health.label}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.05]">
              Adaptive Traffic
              <br />
              <span style={{ color: COLORS.aqua }}>Signal</span>{' '}
              <span style={{ color: COLORS.celadon }}>Optimizer</span>
            </h1>

            <p className="text-sm max-w-md" style={{ color: COLORS.textMuted }}>
              Upload 4 intersection camera feeds or simulate queue counts to compute PressLight phase decisions and green clearance times.
            </p>
          </div>

          <PhaseTimer
            phases={PHASES}
            phase={phase}
            elapsed={elapsed}
            ticking={ticking}
            onPhaseChange={p => {
              setPhase(p)
              setElapsed(0)
              setTicking(false)
            }}
            onToggle={() => setTicking(t => !t)}
            onReset={() => {
              setElapsed(0)
              setTicking(false)
            }}
          />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 pt-7 pb-20">
        {/* Mode Switcher + Pipeline Progress */}
        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <div
            className="inline-flex p-1 rounded-xl"
            style={{ background: COLORS.bgCard, border: `1px solid ${COLORS.border}` }}
          >
            {[
              { id: 'camera', label: 'Camera Vision (/run)', Icon: Camera },
              { id: 'simulator', label: 'Queue Simulator (/signal)', Icon: Sliders },
            ].map(({ id, label, Icon }) => {
              const active = mode === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id)
                    setResult(null)
                    setError(null)
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    background: active ? `${COLORS.plum}55` : 'transparent',
                    color: active ? COLORS.textPrimary : COLORS.textMuted,
                    border: active ? `1px solid ${COLORS.lavender}55` : '1px solid transparent',
                  }}
                >
                  <Icon size={13} style={{ color: active ? COLORS.aqua : COLORS.textDim }} />
                  {label}
                </button>
              )
            })}
          </div>

          {mode === 'camera' && (
            <div className="flex items-center gap-2 text-xs" style={{ color: COLORS.textMuted }}>
              <span>Images uploaded:</span>
              <span className="font-mono font-bold" style={{ color: allUploaded ? COLORS.aqua : COLORS.textPrimary }}>
                {uploadCount} / 4
              </span>
            </div>
          )}
        </div>

        {mode === 'camera' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              {lanes.map(lane => (
                <LaneCard
                  key={lane.id}
                  lane={lane}
                  detectionResult={laneResultMap[lane.id]}
                  onUpload={uploadLane}
                  onClear={clearLane}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={analyseCameras}
              disabled={loading || !allUploaded}
              className="w-full py-3.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all"
              style={{
                cursor: loading || !allUploaded ? 'not-allowed' : 'pointer',
                background:
                  loading || !allUploaded
                    ? COLORS.border
                    : `linear-gradient(135deg, ${COLORS.plum} 0%, ${COLORS.lavender} 100%)`,
                color: loading || !allUploaded ? COLORS.textDim : COLORS.textPrimary,
                boxShadow: loading || !allUploaded ? 'none' : `0 4px 28px ${COLORS.plum}55`,
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Running batched YOLOv8 detection…
                </>
              ) : !allUploaded ? (
                `Upload ${4 - uploadCount} more lane image${4 - uploadCount > 1 ? 's' : ''} to analyse`
              ) : (
                <>
                  <Play size={15} />
                  Analyse Intersection & Recommend Signal
                </>
              )}
            </button>
          </>
        ) : (
          <QueueSimulator
            queues={simQueues}
            loading={loading}
            onChangeQueue={(lid, val) => setSimQueues(prev => ({ ...prev, [lid]: val }))}
            onApplyPreset={preset => {
              setSimQueues(preset)
              runQueueSimulation(preset)
            }}
            onRunSimulation={() => runQueueSimulation(simQueues)}
          />
        )}

        {error && (
          <div
            className="mt-4 px-4 py-3 rounded-xl text-xs flex items-center gap-2"
            style={{
              background: `${COLORS.blackberry}55`,
              border: `1px solid ${COLORS.coral}60`,
              color: '#FBB6CE',
            }}
          >
            <AlertTriangle size={15} style={{ color: COLORS.coral }} />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <Results result={result} lanes={LANES} phases={PHASES} onReset={resetAll} />
        )}
      </main>
    </div>
  )
}
