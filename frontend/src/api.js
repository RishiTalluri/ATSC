const BASE = '/api'

async function requestJson(url, options = {}) {
  const res = await fetch(url, options)
  const text = await res.text()
  let parsed = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }
  if (!res.ok) {
    throw new Error(parsed?.error || text || `Request failed (${res.status})`)
  }
  return parsed
}

export async function checkHealth({ signal } = {}) {
  return requestJson(`${BASE}/health`, { signal })
}

export async function analyzeLane({ lane_id, imageFile, roi_polygon, signal }) {
  const base64 = await fileToOptimizedBase64(imageFile)
  return requestJson(`${BASE}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ lane_id, image_base64: base64, roi_polygon: roi_polygon || null }),
  })
}

export async function getSignal({ intersection_config, lanes, current_phase, elapsed_time, signal }) {
  return requestJson(`${BASE}/signal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      intersection_id: 'int_1',
      current_phase,
      elapsed_time,
      intersection_config,
      lanes,
    }),
  })
}

export async function runPipeline({ lanes, intersection_config, current_phase, elapsed_time, signal }) {
  const payload = await Promise.all(
    lanes.map(async l => ({
      lane_id:      l.lane_id,
      image_base64: await fileToOptimizedBase64(l.imageFile),
      roi_polygon:  l.roi_polygon || null,
    }))
  )

  return requestJson(`${BASE}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      lanes: payload,
      intersection_config,
      current_phase,
      elapsed_time,
    }),
  })
}

/**
 * Resize large camera images on an offscreen canvas before Base64 encoding.
 * Keeps aspect ratio and caps longest side at 960px (YOLOv8 runs at 640px),
 * cutting JSON upload payloads by ~80% on high-res photos.
 */
async function fileToOptimizedBase64(file, maxDim = 960, quality = 0.85) {
  if (!file.type?.startsWith('image/')) {
    return readRawBase64(file)
  }

  try {
    const img = await loadImageElement(file)
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    if (scale >= 1 && file.size <= 350 * 1024) {
      return readRawBase64(file)
    }

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return readRawBase64(file)

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    return dataUrl.split(',')[1]
  } catch {
    return readRawBase64(file)
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = err => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

function readRawBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload  = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(file)
  })
}
