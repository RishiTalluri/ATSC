import { useState, useRef, useEffect } from 'react'
import { runPipeline } from './api.js'

// ── Palette: Pearl Aqua · Celadon · Vintage Lavender · Royal Plum · Blackberry
const C = {
  aqua:        '#97EAD2',
  celadon:     '#8CC7A1',
  lavender:    '#816E94',
  plum:        '#74226C',
  blackberry:  '#4B2142',
  bg:          '#0f0a12',
  bgCard:      '#1a0f1e',
  bgCardAlt:   '#150d19',
  border:      '#2d1f35',
  borderHi:    '#3d2848',
  textPrimary: '#e8f5ef',
  textMuted:   '#9b85ab',
  textDim:     '#4a3558',
}

const DIR = {
  North: { color: C.aqua },
  South: { color: C.celadon },
  East:  { color: C.lavender },
  West:  { color: '#c084c8' },
}

const PHASES = [
  { index: 0, label: 'North – South', serving: ['north_in_1', 'south_in_1'], color: C.aqua },
  { index: 1, label: 'East – West',   serving: ['east_in_1',  'west_in_1'],  color: C.lavender },
]

const LANES = [
  { id: 'north_in_1', dir: 'North', label: 'North' },
  { id: 'south_in_1', dir: 'South', label: 'South' },
  { id: 'east_in_1',  dir: 'East',  label: 'East'  },
  { id: 'west_in_1',  dir: 'West',  label: 'West'  },
]

const CONFIG = {
  lane_order: LANES.map(l => l.id),
  phases: PHASES.map(p => ({ index: p.index, label: p.label, serving_lanes: p.serving, color: p.color })),
  phase_pairs: [[0,1],[1,0],[2,3],[3,2]],
}

export default function App() {
  const [lanes, setLanes]     = useState(LANES.map(l => ({ ...l, file: null, url: null })))
  const [phase, setPhase]     = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [ticking, setTicking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult]   = useState(null)
  const [error, setError]     = useState(null)
  const timerRef = useRef(null)

  useEffect(() => {
    if (ticking) timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
    else clearInterval(timerRef.current)
    return () => clearInterval(timerRef.current)
  }, [ticking])

  function upload(id, file) {
    setResult(null); setError(null)
    setLanes(prev => prev.map(l => l.id === id ? { ...l, file, url: URL.createObjectURL(file) } : l))
  }

  async function analyse() {
    const missing = lanes.filter(l => !l.file)
    if (missing.length) { setError(`Upload images for: ${missing.map(l => l.label).join(', ')}`); return }
    setError(null); setLoading(true); setTicking(false)
    try {
      const data = await runPipeline({
        lanes: lanes.map(l => ({ lane_id: l.id, imageFile: l.file })),
        intersection_config: CONFIG,
        current_phase: phase,
        elapsed_time: elapsed,
      })
      setResult(data)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  function reset() {
    setLanes(LANES.map(l => ({ ...l, file: null, url: null })))
    setResult(null); setError(null); setElapsed(0); setTicking(false); setPhase(0)
  }

  const uploadCount = lanes.filter(l => l.file).length
  const allUploaded = uploadCount === 4

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: "'Inter', system-ui, sans-serif", color: C.textPrimary }}>

      {/* Hero */}
      <div style={{ background: `linear-gradient(135deg, ${C.blackberry} 0%, ${C.plum}99 40%, ${C.bg} 100%)`, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '40px 24px 36px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              {[C.plum, C.lavender, C.aqua].map((c, i) => (
                <div key={i} style={{ width: 10, height: 10, borderRadius: '50%', background: c, boxShadow: `0 0 10px ${c}` }} />
              ))}
              <span style={{ marginLeft: 6, fontSize: 10, color: C.textMuted, letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 700 }}>
                AI-Powered Signal Control
              </span>
            </div>
            <h1 style={{ fontSize: 'clamp(28px, 5vw, 48px)', fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1.05, margin: 0 }}>
              Adaptive Traffic<br />
              <span style={{ color: C.aqua }}>Signal</span>{' '}
              <span style={{ color: C.celadon }}>Optimizer</span>
            </h1>
            <p style={{ margin: '12px 0 0', color: C.textMuted, fontSize: 14, maxWidth: 400 }}>
              Upload one camera image per lane. YOLOv8 detects vehicles, estimates queue lengths, and computes the optimal phase + exact green times.
            </p>
          </div>
          <PhaseTimer phases={PHASES} phase={phase} elapsed={elapsed} ticking={ticking}
            onPhaseChange={p => { setPhase(p); setElapsed(0); setTicking(false) }}
            onToggle={() => setTicking(t => !t)}
            onReset={() => { setElapsed(0); setTicking(false) }} />
        </div>
      </div>

      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '32px 24px 80px' }}>

        {/* Steps bar */}
        <div style={{ display: 'flex', background: C.bgCard, borderRadius: 12, border: `1px solid ${C.border}`, overflow: 'hidden', marginBottom: 28 }}>
          {[
            { n: 1, label: 'Configure phase', done: true },
            { n: 2, label: 'Upload images',   done: allUploaded },
            { n: 3, label: 'View results',    done: !!result },
          ].map((s, i) => (
            <div key={i} style={{ flex: 1, padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 9, borderRight: i < 2 ? `1px solid ${C.border}` : 'none', background: s.done ? C.plum + '18' : 'transparent' }}>
              <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, background: s.done ? C.aqua : C.border, color: s.done ? C.blackberry : C.textDim }}>
                {s.done ? '✓' : s.n}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: s.done ? C.textPrimary : C.textDim }}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Lane uploads */}
        <Label text="Lane camera images" sub={`${uploadCount} / 4 uploaded`} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(218px, 1fr))', gap: 12, margin: '12px 0 24px' }}>
          {lanes.map(lane => <LaneCard key={lane.id} lane={lane} onUpload={upload} />)}
        </div>

        {error && (
          <div style={{ marginBottom: 14, padding: '11px 16px', borderRadius: 10, background: C.blackberry + '40', border: `1px solid ${C.plum}70`, color: '#e8a0d0', fontSize: 13 }}>
            ⚠ {error}
          </div>
        )}

        <button onClick={analyse} disabled={loading || !allUploaded}
          style={{
            width: '100%', padding: '15px', borderRadius: 12, fontSize: 14, fontWeight: 800,
            cursor: loading || !allUploaded ? 'not-allowed' : 'pointer',
            border: 'none', fontFamily: 'inherit', transition: 'all 0.2s',
            background: loading || !allUploaded ? C.border : `linear-gradient(135deg, ${C.plum} 0%, ${C.lavender} 100%)`,
            color: loading || !allUploaded ? C.textDim : C.textPrimary,
            boxShadow: loading || !allUploaded ? 'none' : `0 4px 28px ${C.plum}55`,
          }}>
          {loading ? '⟳  Detecting vehicles…'
            : !allUploaded ? `Upload ${4 - uploadCount} more image${4 - uploadCount > 1 ? 's' : ''} to continue`
            : '▶  Analyse intersection & recommend signal'}
        </button>

        {result && <Results result={result} lanes={lanes} phases={PHASES} onReset={reset} />}
      </div>

      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: ${C.bg}; }
        @keyframes fadeUp { from{opacity:0;transform:translateY(18px)} to{opacity:1;transform:none} }
        @keyframes pulse  { 0%,100%{opacity:1} 50%{opacity:0.45} }
        button:hover:not(:disabled) { filter: brightness(1.1); }
      `}</style>
    </div>
  )
}

function PhaseTimer({ phases, phase, elapsed, ticking, onPhaseChange, onToggle, onReset }) {
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  return (
    <div style={{ background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: 16, padding: '16px 20px', minWidth: 210 }}>
      <div style={{ fontSize: 10, color: C.textDim, letterSpacing: '0.15em', textTransform: 'uppercase', fontWeight: 700, marginBottom: 10 }}>Current phase</div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {phases.map(p => (
          <button key={p.index} onClick={() => onPhaseChange(p.index)}
            style={{ flex: 1, padding: '6px 8px', borderRadius: 8, fontSize: 10, fontWeight: 700, cursor: 'pointer', border: '1px solid', fontFamily: 'inherit', transition: 'all 0.15s', background: phase === p.index ? p.color + '22' : 'transparent', borderColor: phase === p.index ? p.color + '80' : C.border, color: phase === p.index ? p.color : C.textDim }}>
            {p.label}
          </button>
        ))}
      </div>
      <div style={{ textAlign: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 36, fontWeight: 900, fontFamily: 'monospace', letterSpacing: '0.05em', color: ticking ? C.aqua : C.textMuted }}>
          {mm}:{ss}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 7 }}>
        <button onClick={onToggle} style={{ flex: 1, padding: '7px', borderRadius: 8, fontSize: 12, cursor: 'pointer', background: ticking ? C.plum + '33' : C.bgCardAlt, border: `1px solid ${ticking ? C.plum + '60' : C.border}`, color: ticking ? C.lavender : C.textMuted, fontFamily: 'inherit', fontWeight: 700 }}>
          {ticking ? '⏸ Pause' : '▶ Start'}
        </button>
        <button onClick={onReset} style={{ padding: '7px 12px', borderRadius: 8, fontSize: 13, cursor: 'pointer', background: C.bgCardAlt, border: `1px solid ${C.border}`, color: C.textDim, fontFamily: 'inherit' }}>↺</button>
      </div>
    </div>
  )
}

function LaneCard({ lane, onUpload }) {
  const ref   = useRef()
  const color = DIR[lane.dir].color
  return (
    <div onClick={() => ref.current.click()}
      style={{ borderRadius: 12, overflow: 'hidden', cursor: 'pointer', border: `1px solid ${lane.file ? color + '55' : C.border}`, background: lane.file ? color + '09' : C.bgCard, transition: 'all 0.2s', boxShadow: lane.file ? `0 0 18px ${color}14` : 'none' }}>
      <input ref={ref} type="file" accept="image/*,video/*" style={{ display: 'none' }}
        onChange={e => { if (e.target.files[0]) { onUpload(lane.id, e.target.files[0]); e.target.value = '' } }} />
      <div style={{ padding: '10px 13px', display: 'flex', alignItems: 'center', gap: 7, borderBottom: `1px solid ${lane.file ? color + '30' : C.border}` }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', background: color, boxShadow: lane.file ? `0 0 7px ${color}` : 'none' }} />
        <span style={{ fontSize: 12, fontWeight: 700, color: lane.file ? C.textPrimary : C.textMuted }}>{lane.label} Lane</span>
        {lane.file && <span style={{ marginLeft: 'auto', fontSize: 10, color, fontWeight: 800 }}>✓</span>}
      </div>
      {lane.url
        ? <div style={{ position: 'relative', height: 115 }}>
            <img src={lane.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(15,10,18,0.65) 0%, transparent 50%)' }} />
            <span style={{ position: 'absolute', bottom: 6, right: 8, fontSize: 9, color: 'rgba(255,255,255,0.35)' }}>click to change</span>
          </div>
        : <div style={{ height: 115, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
            <div style={{ fontSize: 22, color: C.textDim }}>↑</div>
            <span style={{ fontSize: 11, color: C.textDim }}>Click to upload</span>
          </div>
      }
    </div>
  )
}

function Results({ result, lanes, phases, onReset }) {
  const { lane_results = [], decision, detector_mode } = result
  if (!decision) return null
  const recPhase = phases[decision.recommended_phase]
  const laneMap  = Object.fromEntries(lane_results.map(r => [r.lane_id, r]))
  const timing   = decision.timing

  const badge = {
    custom:    { label: 'UA-DETRAC 99.4% mAP', color: C.aqua },
    roboflow:  { label: 'Roboflow model',       color: C.celadon },
    yolov8s:   { label: 'YOLOv8s generic',      color: C.lavender },
    heuristic: { label: 'Heuristic ⚠',          color: '#f87171' },
  }[detector_mode] || { label: detector_mode || '—', color: C.textMuted }

  return (
    <div style={{ marginTop: 40, animation: 'fadeUp 0.4s ease' }}>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <Label text="Signal recommendation" />
        <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
          <span style={{ fontSize: 11, padding: '3px 10px', borderRadius: 100, fontWeight: 700, background: badge.color + '18', border: `1px solid ${badge.color}40`, color: badge.color }}>
            ● {badge.label}
          </span>
          <button onClick={onReset} style={{ fontSize: 11, color: C.textDim, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>↺ Reset</button>
        </div>
      </div>

      {/* Hero card */}
      {recPhase && (
        <div style={{ borderRadius: 18, padding: '22px 26px', marginBottom: 14, background: `linear-gradient(135deg, ${C.plum}22, ${C.blackberry}88)`, border: `1px solid ${recPhase.color}40`, boxShadow: `0 0 50px ${recPhase.color}15`, display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 56, height: 56, flexShrink: 0 }}>
            <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: recPhase.color + '20', border: `2px solid ${recPhase.color}50` }} />
            <div style={{ position: 'absolute', inset: 10, borderRadius: '50%', background: recPhase.color, boxShadow: `0 0 20px ${recPhase.color}`, animation: 'pulse 1.5s ease-in-out infinite' }} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: C.textDim, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 5 }}>Recommended phase</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: C.textPrimary, letterSpacing: '-0.03em' }}>{decision.phase_label}</div>
            <div style={{ marginTop: 8, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
              {Object.entries(decision.phase_pressures || {}).map(([idx, score]) => {
                const p       = phases[parseInt(idx)]
                const win     = parseInt(idx) === decision.recommended_phase
                const base    = decision.base_pressures?.[idx]
                const penalty = decision.elapsed_penalties?.[idx]
                return (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <div style={{ width: 5, height: 5, borderRadius: '50%', background: p?.color || C.celadon }} />
                    <span style={{ fontSize: 11, color: win ? C.textPrimary : C.textDim }}>
                      {p?.label}: <strong style={{ fontFamily: 'monospace', color: win ? p?.color : C.textDim }}>{score}</strong>
                      {penalty > 0 && <span style={{ fontSize: 9, color: '#f87171', marginLeft: 4 }}>(-{penalty} elapsed)</span>}
                    </span>
                  </div>
                )
              })}
            </div>
            {decision?.reasoning?.elapsed_penalty_applied && (
              <div style={{ marginTop: 8, fontSize: 11, color: '#f5a623', background: '#f5a62312', border: '1px solid #f5a62330', borderRadius: 7, padding: '5px 10px', display: 'inline-block' }}>
                ⏱ {decision.reasoning.note}
              </div>
            )}
          </div>
          {timing && (
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 10, color: C.textDim, marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Green time</div>
              <div style={{ fontSize: 50, fontWeight: 900, fontFamily: 'monospace', color: recPhase.color, lineHeight: 1, letterSpacing: '-0.04em' }}>{timing.recommended_green_time}s</div>
              <div style={{ fontSize: 10, color: C.textDim, marginTop: 3 }}>full cycle: {timing.total_cycle_time}s</div>
            </div>
          )}
        </div>
      )}

      {timing && <TimingPlan timing={timing} phases={phases} />}

      <Label text="Lane detection results" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(208px, 1fr))', gap: 10, margin: '12px 0 18px' }}>
        {lanes.map(lane => {
          const r = laneMap[lane.id] || {}; const color = DIR[lane.dir].color
          const isGreen = recPhase?.serving?.includes(lane.id)
          return (
            <div key={lane.id} style={{ borderRadius: 12, padding: '14px', background: isGreen ? color + '0c' : C.bgCard, border: `1px solid ${isGreen ? color + '45' : C.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                <div style={{ width: 7, height: 7, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }} />
                <span style={{ fontSize: 12, fontWeight: 800, color: C.textPrimary }}>{lane.label} Lane</span>
                {isGreen && <span style={{ marginLeft: 'auto', fontSize: 9, fontWeight: 800, padding: '2px 7px', borderRadius: 100, background: color + '22', color, border: `1px solid ${color}40` }}>GREEN</span>}
              </div>
              {r.error
                ? <p style={{ fontSize: 12, color: '#f87171' }}>{r.error}</p>
                : <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 5, marginBottom: 10 }}>
                      {[['Vehicles', r.vehicle_count ?? 0], ['Queue', r.queue_length ?? 0], ['Stopped', r.stopped_count ?? 0]].map(([lbl, val]) => (
                        <div key={lbl} style={{ background: C.bg, borderRadius: 7, padding: '7px 5px', border: `1px solid ${C.border}`, textAlign: 'center' }}>
                          <div style={{ fontSize: 8, color: C.textDim, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>{lbl}</div>
                          <div style={{ fontSize: 20, fontWeight: 900, fontFamily: 'monospace', color: C.textPrimary }}>{val}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginBottom: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.textDim, marginBottom: 3 }}>
                        <span>Queue depth</span><span style={{ fontFamily: 'monospace' }}>{r.queue_length ?? 0} vehicles</span>
                      </div>
                      <div style={{ height: 3, borderRadius: 99, background: C.border }}>
                        <div style={{ height: '100%', borderRadius: 99, transition: 'width 0.6s', width: `${Math.min(100, ((r.queue_length ?? 0) / 15) * 100)}%`, background: `linear-gradient(90deg, ${color}70, ${color})` }} />
                      </div>
                    </div>
                    {r.confidence != null && <div style={{ fontSize: 9, color: C.textDim }}>Confidence: <span style={{ color: C.textMuted, fontFamily: 'monospace' }}>{(r.confidence * 100).toFixed(0)}%</span></div>}
                  </>
              }
            </div>
          )
        })}
      </div>

      <details>
        <summary style={{ fontSize: 11, color: C.textDim, cursor: 'pointer', userSelect: 'none', padding: '4px 0' }}>Raw API response</summary>
        <pre style={{ marginTop: 8, padding: 12, borderRadius: 10, background: C.bg, border: `1px solid ${C.border}`, color: C.textDim, fontSize: 10, overflow: 'auto', maxHeight: 240 }}>{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
  )
}

function TimingPlan({ timing, phases }) {
  if (!timing?.cycle_plan) return null
  const { cycle_plan, total_cycle_time } = timing
  const YELLOW = 3

  return (
    <div style={{ borderRadius: 16, padding: '18px 20px', marginBottom: 18, background: C.bgCard, border: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <Label text="Signal timing plan" />
        <span style={{ fontSize: 11, color: C.textDim, fontFamily: 'monospace' }}>Full cycle: {total_cycle_time}s</span>
      </div>

      {/* Timeline */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', height: 34, borderRadius: 9, overflow: 'hidden', gap: 2 }}>
          {cycle_plan.map((step, i) => {
            const color = phases[step.phase]?.color || C.aqua
            return (
              <div key={i} style={{ display: 'flex', flex: step.green_time + YELLOW + 2 }}>
                <div style={{ flex: step.green_time, background: i === 0 ? color : color + '55', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: i === 0 ? C.blackberry : 'rgba(0,0,0,0.5)', whiteSpace: 'nowrap', padding: '0 6px' }}>
                    {step.label} · {step.green_time}s
                  </span>
                </div>
                <div style={{ flex: YELLOW, background: '#c48000aa' }} />
                <div style={{ flex: 2, background: C.bg }} />
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
          {[[C.aqua, 'Green (active)'], [C.lavender + '55', 'Green (queued)'], ['#c48000aa', 'Yellow 3s'], [C.bg, 'All-red 2s']].map(([bg, lbl]) => (
            <div key={lbl} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: bg, border: `1px solid ${C.border}` }} />
              <span style={{ fontSize: 10, color: C.textDim }}>{lbl}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Phase cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {cycle_plan.map((step, i) => {
          const color = phases[step.phase]?.color || C.aqua
          const isFirst = i === 0
          return (
            <div key={i} style={{ borderRadius: 11, padding: '13px 15px', background: isFirst ? color + '0e' : C.bgCardAlt, border: `1px solid ${isFirst ? color + '40' : C.border}` }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 11, flexWrap: 'wrap' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, boxShadow: isFirst ? `0 0 9px ${color}` : 'none' }} />
                <span style={{ fontSize: 13, fontWeight: 800, color: isFirst ? C.textPrimary : C.textMuted }}>{step.label}</span>
                {isFirst && <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 100, fontWeight: 800, letterSpacing: '0.1em', background: color + '22', color, border: `1px solid ${color}50` }}>NEXT GREEN</span>}
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span style={{ fontSize: 19, fontWeight: 900, fontFamily: 'monospace', color: isFirst ? color : C.textMuted }}>{step.green_time}s</span>
                  <span style={{ fontSize: 10, color: C.textDim, fontFamily: 'monospace' }}>{step.green_start}s → {step.phase_end}s</span>
                </div>
              </div>

              {/* Lane cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 7 }}>
                {Object.entries(step.serving_lanes).map(([lid, info]) => {
                  const dirKey    = lid.replace('_in_1','').replace('_',' ')
                  const dk2       = dirKey.charAt(0).toUpperCase() + dirKey.slice(1)
                  const laneColor = DIR[dk2]?.color || color
                  const fillPct   = step.green_time > 0 ? Math.min(100, (info.clearance_time / step.green_time) * 100) : 0

                  return (
                    <div key={lid} style={{ borderRadius: 9, padding: '11px 13px', background: C.bg, border: `1px solid ${info.will_clear ? C.celadon + '30' : '#f8717128'}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 7 }}>
                        <div style={{ width: 5, height: 5, borderRadius: '50%', background: laneColor }} />
                        <span style={{ fontSize: 10, color: C.textMuted, fontWeight: 700, textTransform: 'capitalize' }}>{dirKey} lane</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, marginBottom: 7 }}>
                        <span style={{ fontSize: 24, fontWeight: 900, fontFamily: 'monospace', color: C.textPrimary, lineHeight: 1 }}>{info.clearance_time}s</span>
                        <span style={{ fontSize: 10, color: C.textDim }}>to clear {info.queue} vehicle{info.queue !== 1 ? 's' : ''}</span>
                      </div>
                      <div style={{ height: 4, borderRadius: 99, background: C.border, marginBottom: 4 }}>
                        <div style={{ height: '100%', borderRadius: 99, width: `${fillPct}%`, background: info.will_clear ? `linear-gradient(90deg, ${C.celadon}80, ${C.celadon})` : `linear-gradient(90deg, #f87171aa, #f87171)`, transition: 'width 0.5s' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.textDim, marginBottom: 5 }}>
                        <span>{fillPct.toFixed(0)}% of green used</span>
                        <span>{step.green_time}s avail.</span>
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: info.will_clear ? C.celadon : '#f87171' }}>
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

function Label({ text, sub }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.15em', textTransform: 'uppercase', color: C.textMuted }}>{text}</span>
      {sub && <span style={{ fontSize: 11, color: C.textDim }}>— {sub}</span>}
    </div>
  )
}
