const BASE = '/api'

export async function analyzeLane({ lane_id, imageFile, roi_polygon }) {
  const base64 = await fileToBase64(imageFile)
  const res = await fetch(`${BASE}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lane_id, image_base64: base64, roi_polygon: roi_polygon || null }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function getSignal({ intersection_config, lanes, current_phase, elapsed_time }) {
  const res = await fetch(`${BASE}/signal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intersection_id: 'int_1',
      current_phase,
      elapsed_time,
      intersection_config,
      lanes,
    }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function runPipeline({ lanes, intersection_config, current_phase, elapsed_time }) {
  const payload = await Promise.all(lanes.map(async l => ({
    lane_id:       l.lane_id,
    image_base64:  await fileToBase64(l.imageFile),
    roi_polygon:   l.roi_polygon || null,
  })))

  const res = await fetch(`${BASE}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lanes:               payload,
      intersection_config,
      current_phase,
      elapsed_time,
    }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload  = () => resolve(r.result.split(',')[1])
    r.onerror = reject
    r.readAsDataURL(file)
  })
}
