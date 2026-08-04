import { useState } from 'react'
import ModelInfo from './components/ModelInfo'
import FileUpload from './components/FileUpload'
import SingleReading from './components/SingleReading'

const TABS = [
  { id: 'batch', label: 'Batch Prediction' },
  { id: 'single', label: 'Single Reading' },
]

export default function App() {
  const [tab, setTab] = useState('batch')

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          MEDA <span className="accent">Virtual Pressure Sensor</span>
        </h1>
        <p className="app-subtitle">
          Reconstructs Martian atmospheric pressure (Pascals) from other MEDA
          sensor readings on the Mars 2020 Perseverance rover. When the real
          pressure sensor is unavailable, this Random Forest model acts as a
          virtual sensor — recovering the missing signal from solar geometry,
          temperature, humidity and thermal-infrared irradiance.
        </p>
      </header>

      <ModelInfo />

      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'batch' ? <FileUpload /> : <SingleReading />}

      <footer className="app-footer">
        Cardiff Metropolitan University · CIS 6005 Computational Intelligence ·
        MEDA Virtual Pressure Sensor
      </footer>
    </div>
  )
}
