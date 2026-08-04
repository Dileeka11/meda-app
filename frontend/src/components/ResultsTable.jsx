import { useState } from 'react'
import { downloadBatchCsv } from '../api'

const PAGE_SIZE = 50

// Paginated table of row_id + predicted PRESSURE, with a CSV download button
// that re-runs the batch against /predict-batch/csv for the original file.
export default function ResultsTable({ predictions, file }) {
  const [page, setPage] = useState(0)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState(null)

  if (!predictions || predictions.length === 0) return null

  const pageCount = Math.ceil(predictions.length / PAGE_SIZE)
  const safePage = Math.min(page, pageCount - 1)
  const start = safePage * PAGE_SIZE
  const rows = predictions.slice(start, start + PAGE_SIZE)

  async function handleDownload() {
    if (!file) return
    setError(null)
    setDownloading(true)
    try {
      await downloadBatchCsv(file)
    } catch (err) {
      setError(err.message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <h2 className="card-title" style={{ margin: 0 }}>
          Predictions ({predictions.length.toLocaleString()} rows)
        </h2>
        <button
          className="btn btn-secondary"
          onClick={handleDownload}
          disabled={downloading || !file}
        >
          {downloading ? 'Preparing…' : 'Download CSV'}
        </button>
      </div>

      {error && <div className="banner banner-error">Download failed: {error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: '30%' }}>row_id</th>
              <th>PRESSURE (Pa)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.row_id}>
                <td>{r.row_id}</td>
                <td className="num">{r.PRESSURE.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span className="page-info">
          Page {safePage + 1} of {pageCount} · rows {start + 1}–
          {Math.min(start + PAGE_SIZE, predictions.length)}
        </span>
        <div className="controls">
          <button
            className="page-btn"
            onClick={() => setPage(0)}
            disabled={safePage === 0}
          >
            « First
          </button>
          <button
            className="page-btn"
            onClick={() => setPage(safePage - 1)}
            disabled={safePage === 0}
          >
            ‹ Prev
          </button>
          <button
            className="page-btn"
            onClick={() => setPage(safePage + 1)}
            disabled={safePage >= pageCount - 1}
          >
            Next ›
          </button>
          <button
            className="page-btn"
            onClick={() => setPage(pageCount - 1)}
            disabled={safePage >= pageCount - 1}
          >
            Last »
          </button>
        </div>
      </div>
    </div>
  )
}
