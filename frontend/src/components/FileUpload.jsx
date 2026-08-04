import { useRef, useState } from 'react'
import { predictBatch } from '../api'
import ResultsTable from './ResultsTable'
import PressureChart from './PressureChart'

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const ACCEPTED = ['.csv', '.parquet', '.pq']

function isAccepted(name) {
  const lower = name.toLowerCase()
  return ACCEPTED.some((ext) => lower.endsWith(ext))
}

// Drag-and-drop / click-to-browse batch prediction with visible progress and
// error handling. Owns the results (table + chart) for the uploaded file.
export default function FileUpload() {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  async function runPrediction(selected) {
    setError(null)
    setResult(null)

    if (!isAccepted(selected.name)) {
      setFile(selected)
      setError('Unsupported file type. Please upload a .csv or .parquet file.')
      return
    }

    setFile(selected)
    setLoading(true)
    try {
      const data = await predictBatch(selected)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) runPrediction(dropped)
  }

  function onSelect(e) {
    const picked = e.target.files?.[0]
    if (picked) runPrediction(picked)
    // Allow re-selecting the same file.
    e.target.value = ''
  }

  return (
    <div>
      <div className="card">
        <h2 className="card-title">Batch Prediction</h2>
        <div
          className={`dropzone${dragging ? ' dragging' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
          }}
        >
          <div className="dropzone-icon">🛰️</div>
          <div className="dropzone-primary">
            Drop a CSV or Parquet file here, or click to browse
          </div>
          <div className="dropzone-secondary">
            Required columns: LMST, LTST, SOLAR_ZENITHAL_ANGLE,
            SOLAR_LONGITUDE_ANGLE · up to 200,000 rows
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.parquet,.pq"
            onChange={onSelect}
            style={{ display: 'none' }}
          />
        </div>

        {file && (
          <div className="file-meta">
            <span>
              <span className="label">File:</span>
              <strong>{file.name}</strong>
            </span>
            <span>
              <span className="label">Size:</span>
              <strong>{formatBytes(file.size)}</strong>
            </span>
            {result && (
              <span>
                <span className="label">Rows:</span>
                <strong>{result.row_count.toLocaleString()}</strong>
              </span>
            )}
            {result && (
              <span>
                <span className="label">Processed in:</span>
                <strong>{result.processing_time_s}s</strong>
              </span>
            )}
          </div>
        )}

        {loading && (
          <div className="progress">
            <span className="spinner" /> Predicting pressures…
          </div>
        )}

        {error && <div className="banner banner-error">{error}</div>}
      </div>

      {result && (
        <>
          <div className="card">
            <h2 className="card-title">Summary Statistics</h2>
            <div className="summary-grid">
              {[
                ['Mean', result.summary.mean],
                ['Std Dev', result.summary.std],
                ['Min', result.summary.min],
                ['Max', result.summary.max],
              ].map(([label, val]) => (
                <div className="metric" key={label}>
                  <div className="metric-label">{label}</div>
                  <div className="metric-value">
                    {val.toFixed(2)}
                    <span
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-dim)',
                        marginLeft: 4,
                      }}
                    >
                      Pa
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <PressureChart predictions={result.predictions} />
          <ResultsTable predictions={result.predictions} file={file} />
        </>
      )}
    </div>
  )
}
