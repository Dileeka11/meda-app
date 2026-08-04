import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

const MAX_POINTS = 2000

// Evenly downsample to at most MAX_POINTS while preserving row_id on X.
function downsample(predictions) {
  if (predictions.length <= MAX_POINTS) {
    return predictions.map((p) => ({ row_id: p.row_id, PRESSURE: p.PRESSURE }))
  }
  const step = predictions.length / MAX_POINTS
  const out = []
  for (let i = 0; i < MAX_POINTS; i++) {
    const p = predictions[Math.floor(i * step)]
    out.push({ row_id: p.row_id, PRESSURE: p.PRESSURE })
  }
  return out
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const point = payload[0].payload
  return (
    <div
      style={{
        background: '#221d1a',
        border: '1px solid #4a3d36',
        borderRadius: 6,
        padding: '8px 12px',
        fontSize: 13,
        color: '#f2ece6',
      }}
    >
      <div style={{ color: '#857a71' }}>Row {point.row_id}</div>
      <div style={{ color: '#f0a24a', fontWeight: 700 }}>
        {point.PRESSURE.toFixed(2)} Pa
      </div>
    </div>
  )
}

// LineChart of predicted pressure vs row index.
export default function PressureChart({ predictions }) {
  if (!predictions || predictions.length === 0) return null

  const data = downsample(predictions)
  const downsampled = predictions.length > MAX_POINTS

  return (
    <div className="card">
      <h2 className="card-title">Predicted Pressure Profile</h2>
      <div style={{ width: '100%', height: 340 }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
            <CartesianGrid stroke="#3a302b" strokeDasharray="3 3" />
            <XAxis
              dataKey="row_id"
              stroke="#857a71"
              tick={{ fill: '#b3a79d', fontSize: 12 }}
              label={{
                value: 'Row index',
                position: 'insideBottom',
                offset: -2,
                fill: '#857a71',
                fontSize: 12,
              }}
            />
            <YAxis
              stroke="#857a71"
              tick={{ fill: '#b3a79d', fontSize: 12 }}
              domain={['auto', 'auto']}
              width={64}
              label={{
                value: 'Pressure (Pa)',
                angle: -90,
                position: 'insideLeft',
                fill: '#857a71',
                fontSize: 12,
                style: { textAnchor: 'middle' },
              }}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line
              type="monotone"
              dataKey="PRESSURE"
              stroke="#e77d11"
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {downsampled && (
        <p className="chart-note">
          Showing {MAX_POINTS.toLocaleString()} of{' '}
          {predictions.length.toLocaleString()} points (evenly downsampled for
          rendering).
        </p>
      )}
    </div>
  )
}
