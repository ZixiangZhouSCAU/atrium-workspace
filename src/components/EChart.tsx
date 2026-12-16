import { useEffect, useRef } from 'react'
import { init, use, type ECharts, type EChartsCoreOption, type ECElementEvent } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { GeoComponent, TitleComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { MapChart, ScatterChart, GraphChart, RadarChart, SankeyChart, PieChart } from 'echarts/charts'

use([
  CanvasRenderer,
  GeoComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
  MapChart,
  ScatterChart,
  GraphChart,
  RadarChart,
  SankeyChart,
  PieChart,
])

export default function EChart({
  option,
  onClick,
}: {
  option: EChartsCoreOption
  onClick?: (event: ECElementEvent) => void
}) {
  const container = useRef<HTMLDivElement>(null),
    chart = useRef<ECharts | null>(null)
  useEffect(() => {
    const el = container.current!,
      instance = init(el)
    chart.current = instance
    let raf = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => instance.resize())
    })
    observer.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])
  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true })
  }, [option])
  useEffect(() => {
    const instance = chart.current!
    if (onClick) instance.on('click', onClick)
    return () => {
      instance.off('click', onClick)
    }
  }, [onClick])
  return <div ref={container} style={{ width: '100%', height: '100%' }} />
}
