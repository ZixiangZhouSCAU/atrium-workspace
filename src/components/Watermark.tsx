import { Picker } from '../design-system/fields'
import { FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import { assetUrl, type Data } from '../api'
import { download } from '../utils/formAutofill'
import { useI18n } from '../i18n'

export default function Watermark({
  items,
  name,
  close,
}: {
  items: Data[]
  name: string
  close: () => void
}) {
  const { t } = useI18n()
  const [id, choose] = useState(items.find((i) => i.type === 'id_card')?.id ?? items[0].id)
  const [text, set] = useState(t('For Official Onboarding Verification Only — Invalid Otherwise', '仅用于官方入职 / 审核办理，他用无效')),
    [density, space] = useState(5),
    [angle, rotate] = useState(30)
  const [status, report] = useState(t('Rendering…', '渲染中…')),
    ref = useRef<HTMLCanvasElement>(null)
  const item = items.find((i) => i.id === id)!

  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    let active = true
    async function draw() {
      report(t('Rendering…', '渲染中…'))
      canvas.width = 0
      const image = new Image()
      if (item.filePath) {
        image.crossOrigin = 'anonymous'
        image.src = assetUrl(item.filePath)
        await image.decode()
      }
      if (!active) return
      const w = (canvas.width = image.naturalWidth || 1600),
        h = (canvas.height = image.naturalHeight || 1000)
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, w, h)
      if (item.filePath) ctx.drawImage(image, 0, 0)
      else {
        ctx.fillStyle = '#f8fafd'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = '#93c5fd'
        ctx.strokeRect(40, 40, w - 80, h - 80)
        ctx.strokeRect(50, 50, w - 100, h - 100)
        ctx.fillStyle = '#0f172a'
        ctx.textAlign = 'center'
        ;[item.name, name, item.number, item.issuer, item.issueDate].forEach((line, i) => {
          ctx.font = (i ? '50' : '80') + 'px sans-serif'
          ctx.fillText(line || '', 800, 230 + i * 145, 1400)
        })
      }
      ctx.translate(w / 2, h / 2)
      ctx.rotate((-angle * Math.PI) / 180)
      ctx.fillStyle = 'rgba(30,58,138,.22)'
      ctx.textAlign = 'center'
      const size = Math.min(w, h) / 26,
        r = Math.hypot(w, h) / 2
      ctx.font = size + 'px sans-serif'
      const step = Math.min(w, h) / density,
        width = Math.min(ctx.measureText(text).width, w * 0.72) + step * 0.6
      for (let y = 0; y < r + step; y += step)
        for (let x = 0; x < r + width; x += width) {
          for (const a of x ? [x, -x] : [0])
            for (const b of y ? [y, -y] : [0]) ctx.fillText(text, a, b, w * 0.72)
        }
      report('')
    }
    draw().catch(() => {
      if (active) report(t('Could not load original scan. Please upload a valid image.', '无法读取原件，请替换为有效图片。'))
    })
    return () => {
      active = false
    }
  }, [item, text, density, angle, name, t])

  return (
    <Modal title={t('Generate Watermarked Copy', '生成水印复印件')} close={close}>
      <Picker aria-label="水印材料" value={id} onChange={(e) => choose(+e.target.value)}>
        {items.map((i) => (
          <option value={i.id} key={i.id}>
            {i.name}
          </option>
        ))}
      </Picker>
      <canvas ref={ref} style={{ width: '100%', maxHeight: '40vh', objectFit: 'contain' }} />
      <small>
        {status ||
          (!item.filePath
            ? t('No scan uploaded — rendering structured preview card', '尚未上传原件，当前为结构化文字示意件')
            : t('Processed 100% locally in memory', '原件仅在本机内存中处理'))}
      </small>
      <label>
        {t('Purpose Watermark Text', '用途水印文字')}
        <FieldInput value={text} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="pairs">
        <label>
          {t('Density', '密度')} ({density})
          <FieldInput type="range" min="2" max="12" value={density} onChange={(e) => space(+e.target.value)} />
        </label>
        <label>
          {t('Angle', '角度')} ({angle}°)
          <FieldInput type="range" min="-90" max="90" value={angle} onChange={(e) => rotate(+e.target.value)} />
        </label>
      </div>
      <Button variant="outline"
        isDisabled={!!status || !text.trim()}
        className="outlineBtn"
        onPress={() =>
          ref.current?.toBlob((b) => (b ? download(b, item.name + '-watermarked.png') : alert(t('Failed to export PNG.', '图片导出失败'))))
        }
      >
        {t('Download PNG Copy', '下载 PNG 复印件')}
      </Button>
    </Modal>
  )
}
