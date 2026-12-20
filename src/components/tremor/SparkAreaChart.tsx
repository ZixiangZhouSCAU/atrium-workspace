// Tremor Spark Chart v1.0.0, Apache-2.0. See LICENSE.
// https://github.com/tremorlabs/tremor/blob/main/src/components/SparkChart/SparkChart.tsx
// Adapted for one series per metric, inherited theme colors and a zero baseline.
import { useId } from 'react'
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'

export default function SparkAreaChart({ data, label }: { data: number[]; label: string }) {
  const areaId = useId()
  return (
    <div className="qj-spark" role="img" aria-label={label}>
      <ResponsiveContainer>
        <AreaChart
          data={data.map((value, day) => ({ day, value }))}
          margin={{ bottom: 1, left: 1, right: 1, top: 1 }}
        >
          <XAxis hide dataKey="day" />
          <YAxis hide domain={[(low: number) => Math.min(0, low), (high: number) => Math.max(0, high)]} />
          <defs>
            <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="currentColor" stopOpacity={0.4} />
              <stop offset="95%" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            dot={false}
            type="linear"
            dataKey="value"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            isAnimationActive={false}
            fill={`url(#${areaId})`}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
