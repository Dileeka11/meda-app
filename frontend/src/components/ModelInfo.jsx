import { useEffect, useState } from 'react'
import { getHealth } from '../api'

// Small metric cards summarising the served model (from GET /health).
export default function ModelInfo() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    getHealth()
      .then((data) => {
        if (!cancelled) setHealth(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (error) {
    return (
      <div className="banner banner-error">
        Could not reach the model service: {error}. Is the backend running on the
        expected URL?
      </div>
    )
  }

  if (!health) {
    return (
      <div className="progress">
        <span className="spinner" /> Loading model information…
      </div>
    )
  }

  const metrics = [
    { label: 'Model Type', value: health.model_type, small: true },
    { label: 'Target', value: `${health.target} (${health.unit})`, small: true },
    { label: 'Feature Count', value: health.feature_count },
    {
      label: 'Validation MSE',
      value: Number(health.valid_mse).toFixed(4),
    },
    {
      label: 'Public LB Score',
      value: Number(health.public_lb).toLocaleString(),
    },
  ]

  return (
    <div className="card">
      <h2 className="card-title">Model Overview</h2>
      <div className="metric-grid">
        {metrics.map((m) => (
          <div className="metric" key={m.label}>
            <div className="metric-label">{m.label}</div>
            <div className={`metric-value${m.small ? ' small' : ''}`}>{m.value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
