// Centralised API client for the MEDA Virtual Pressure Sensor backend.
// Base URL comes from VITE_API_URL, defaulting to the local FastAPI server.

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

/** Pull a human-readable message out of a failed fetch Response. */
async function extractError(res) {
  let detail = `Request failed (HTTP ${res.status})`
  try {
    const data = await res.json()
    if (data && data.detail) {
      detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    }
  } catch {
    // Response was not JSON — keep the generic message.
  }
  return detail
}

/** GET /health — model metadata for the ModelInfo panel. */
export async function getHealth() {
  const res = await fetch(`${BASE_URL}/health`)
  if (!res.ok) throw new Error(await extractError(res))
  return res.json()
}

/** POST /predict — single reading. `reading` is a plain object. */
export async function predictSingle(reading) {
  const res = await fetch(`${BASE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reading),
  })
  if (!res.ok) throw new Error(await extractError(res))
  return res.json()
}

/** POST /predict-batch — CSV/Parquet file, returns predictions + summary. */
export async function predictBatch(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE_URL}/predict-batch`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) throw new Error(await extractError(res))
  return res.json()
}

/**
 * POST /predict-batch/csv — CSV/Parquet file, returns a downloadable CSV Blob.
 * Triggers a browser download of predictions.csv.
 */
export async function downloadBatchCsv(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE_URL}/predict-batch/csv`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) throw new Error(await extractError(res))

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'predictions.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export { BASE_URL }
