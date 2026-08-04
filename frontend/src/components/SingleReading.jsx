import { useState } from 'react'
import { predictSingle } from '../api'

// Field definitions: required first, then optional. Placeholders carry sensible
// example values within the model's training ranges.
const REQUIRED_FIELDS = [
  { name: 'LMST', label: 'LMST', placeholder: '00001M16:05:31.315', hint: 'Local Mean Solar Time', type: 'text' },
  { name: 'LTST', label: 'LTST', placeholder: '0001 15:28:01', hint: 'Local True Solar Time', type: 'text' },
  { name: 'SOLAR_ZENITHAL_ANGLE', label: 'Solar Zenithal Angle', placeholder: '45.2', hint: 'degrees', type: 'number' },
  { name: 'SOLAR_LONGITUDE_ANGLE', label: 'Solar Longitude Angle', placeholder: '12.0', hint: 'degrees (Ls)', type: 'number' },
]

const OPTIONAL_FIELDS = [
  { name: 'HUMIDITY_LOCAL_TEMP', label: 'Humidity Local Temp', placeholder: '230.0', hint: 'K', type: 'number' },
  { name: 'LOCAL_RELATIVE_HUMIDITY', label: 'Local Relative Humidity', placeholder: '3.1', hint: '%', type: 'number' },
  { name: 'VOLUME_MIXING_RATIO', label: 'Volume Mixing Ratio', placeholder: '25.0', hint: 'ppm', type: 'number' },
  { name: 'UPWARD_LW_IRRADIANCE', label: 'Upward LW Irradiance', placeholder: '180.0', hint: 'W/m²', type: 'number' },
  { name: 'DOWNWARD_LW_IRRADIANCE', label: 'Downward LW Irradiance', placeholder: '40.0', hint: 'W/m²', type: 'number' },
  { name: 'SCLK', label: 'SCLK', placeholder: '500167975', hint: 'spacecraft clock', type: 'number' },
]

function initialState() {
  const s = {}
  ;[...REQUIRED_FIELDS, ...OPTIONAL_FIELDS].forEach((f) => (s[f.name] = ''))
  return s
}

// Form for a single reading; posts to /predict and shows the pressure large.
export default function SingleReading() {
  const [values, setValues] = useState(initialState)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  function update(name, value) {
    setValues((v) => ({ ...v, [name]: value }))
  }

  function fillExample() {
    const ex = {}
    ;[...REQUIRED_FIELDS, ...OPTIONAL_FIELDS].forEach((f) => (ex[f.name] = f.placeholder))
    setValues(ex)
    setError(null)
    setResult(null)
  }

  function buildPayload() {
    const payload = {}
    for (const f of REQUIRED_FIELDS) {
      const raw = values[f.name].trim()
      if (raw === '') throw new Error(`"${f.label}" is required.`)
      payload[f.name] = f.type === 'number' ? Number(raw) : raw
      if (f.type === 'number' && Number.isNaN(payload[f.name])) {
        throw new Error(`"${f.label}" must be a number.`)
      }
    }
    for (const f of OPTIONAL_FIELDS) {
      const raw = values[f.name].trim()
      if (raw === '') continue
      const num = Number(raw)
      if (Number.isNaN(num)) throw new Error(`"${f.label}" must be a number.`)
      payload[f.name] = num
    }
    return payload
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)
    setResult(null)

    let payload
    try {
      payload = buildPayload()
    } catch (err) {
      setError(err.message)
      return
    }

    setLoading(true)
    try {
      const data = await predictSingle(payload)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function renderField(f) {
    const required = REQUIRED_FIELDS.includes(f)
    return (
      <div className="field" key={f.name}>
        <label htmlFor={f.name}>
          {f.label}
          {required && <span className="req">*</span>}
        </label>
        <input
          id={f.name}
          type={f.type === 'number' ? 'text' : 'text'}
          inputMode={f.type === 'number' ? 'decimal' : 'text'}
          placeholder={f.placeholder}
          value={values[f.name]}
          onChange={(e) => update(f.name, e.target.value)}
        />
        <span className="hint">{f.hint}</span>
      </div>
    )
  }

  return (
    <div>
      <form className="card" onSubmit={onSubmit}>
        <h2 className="card-title">Single Reading</h2>

        <p className="section-label">Required</p>
        <div className="form-grid">{REQUIRED_FIELDS.map(renderField)}</div>

        <p className="section-label" style={{ marginTop: 22 }}>
          Optional
        </p>
        <div className="form-grid">{OPTIONAL_FIELDS.map(renderField)}</div>

        {error && <div className="banner banner-error">{error}</div>}

        <div className="btn-row">
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? 'Predicting…' : 'Predict Pressure'}
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={fillExample}
            disabled={loading}
          >
            Fill Example
          </button>
        </div>

        {loading && (
          <div className="progress">
            <span className="spinner" /> Contacting model…
          </div>
        )}
      </form>

      {result && (
        <div className="big-result">
          <div className="label">Predicted Atmospheric Pressure</div>
          <div className="value">
            {result.PRESSURE.toFixed(2)}
            <span className="unit">{result.unit}</span>
          </div>
        </div>
      )}
    </div>
  )
}
