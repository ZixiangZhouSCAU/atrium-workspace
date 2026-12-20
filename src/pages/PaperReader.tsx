import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { askFromRecord } from './knowledgeActions'
import { useEffect, useRef, useState } from 'react'
import { assetUrl, type Data } from '../api'
import { pdfLibrary } from '../utils/pdfExtract'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, TextLayer, RenderTask } from 'pdfjs-dist'

export default function PaperReader({
  p,
  jump,
  action,
  attach,
  cache,
}: {
  p: Data
  jump: (page: number) => void
  action: (mode: string, text: string) => void
  attach: (file: File) => void
  cache: Map<number, string>
}) {
  const page = Number(p.currentPage || 1)
  const box = useRef<HTMLDivElement>(null),
    sheet = useRef<HTMLDivElement>(null)
  const [width, W] = useState(0),
    [zoom, Z] = useState(0),
    [plain, P] = useState(false)
  const [doc, D] = useState<PDFDocumentProxy>(),
    [error, E] = useState(''),
    [text, T] = useState('')
  const [pop, S] = useState<{ x: number; y: number; text: string }>()
  const max = doc?.numPages || p.totalPages
  function go(n: number) {
    if (Number.isInteger(n) && n >= 1 && n <= max) jump(n)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement).closest('input,textarea,select,[contenteditable],[role=dialog]')
      )
        return
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        go(page + (e.key === 'ArrowLeft' ? -1 : 1))
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const observer = new ResizeObserver(() => W(box.current?.clientWidth || 0))
    observer.observe(box.current!)
    const select = () => {
      const s = window.getSelection(),
        text = s?.toString().trim() || ''
      if (
        !s ||
        text.length < 2 ||
        !sheet.current?.contains(s.anchorNode) ||
        !sheet.current.contains(s.focusNode)
      ) {
        S(undefined)
        return
      }
      const r = s.getRangeAt(0).getBoundingClientRect()
      S({
        text,
        x: Math.max(8, Math.min(innerWidth - 410, r.left)),
        y: r.top > 64 ? r.top - 55 : Math.min(innerHeight - 60, r.bottom + 6),
      })
    }
    document.addEventListener('selectionchange', select)
    return () => {
      observer.disconnect()
      document.removeEventListener('selectionchange', select)
    }
  }, [])
  useEffect(() => {
    if (!p.pdfPath) return
    let gone = false,
      task: PDFDocumentLoadingTask | undefined
    pdfLibrary()
      .then(async (pdf) => {
        if (gone) return
        task = pdf.getDocument({ url: assetUrl(p.pdfPath), isEvalSupported: false })
        const d = await task.promise
        if (!gone) D(d)
      })
      .catch(() => {
        if (!gone) E('PDF 加载失败，已切换文本')
      })
    return () => {
      gone = true
      void task?.destroy()
    }
  }, [p.pdfPath])
  useEffect(() => {
    S(undefined)
    T(cache.get(page) || '')
    box.current!.scrollTop = 0
    if (!doc) return
    let gone = false,
      render: RenderTask | undefined,
      layer: TextLayer | undefined
    const host = sheet.current!
    if (!plain) host.replaceChildren()
    async function show(d: PDFDocumentProxy) {
      const pdf = await pdfLibrary()
      const pg = await d.getPage(page)
      const content = await pg.getTextContent()
      if (gone) return
      const value = content.items.map((x) => ('str' in x ? x.str : '')).join(' ')
      cache.set(page, value)
      T(value)
      for (const n of [page - 1, page + 1]) {
        if (n > 0 && n <= d.numPages && !cache.has(n) && !p.pages?.[n - 1]) {
          void d
            .getPage(n)
            .then((pg) => pg.getTextContent())
            .then((c) => {
              if (!gone) cache.set(n, c.items.map((x) => ('str' in x ? x.str : '')).join(' '))
            })
            .catch(() => {})
        }
      }
      if (plain || !width) return
      const scale = zoom / 100 || (width - 36) / pg.getViewport({ scale: 1 }).width
      const viewport = pg.getViewport({ scale })
      const canvas = document.createElement('canvas'),
        overlay = document.createElement('div')
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.ceil(viewport.width * ratio)
      canvas.height = Math.ceil(viewport.height * ratio)
      canvas.style.width = viewport.width + 'px'
      canvas.style.height = viewport.height + 'px'
      overlay.className = 'study-layer'
      overlay.style.setProperty('--total-scale-factor', String(scale))
      host.replaceChildren(canvas, overlay)
      render = pg.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] })
      layer = new pdf.TextLayer({ container: overlay, viewport, textContentSource: content })
      await Promise.all([render.promise, layer.render()])
    }
    show(doc).catch(() => {
      if (!gone) {
        P(true)
        E('该页渲染失败，已切换文本')
      }
    })
    return () => {
      gone = true
      render?.cancel()
      layer?.cancel()
    }
  }, [doc, page, width, zoom, plain, cache])
  const readable = plain || !p.pdfPath || !!error
  return (
    <div
      className="study-reader"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!p.pdfPath && e.dataTransfer.files[0]) attach(e.dataTransfer.files[0])
      }}
    >
      <div className="study-bar">
        <Button size="sm" variant="ghost" isDisabled={page <= 1} onPress={() => go(page - 1)}>
          <ChevronLeft size={15} />上一页
        </Button>
        <FieldInput
          aria-label="页码"
          key={page}
          style={{ width: 58 }}
          type="number"
          defaultValue={page}
          min={1}
          max={max}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) => {
            go(+e.target.value)
            e.target.value = String(page)
          }}
        />{' '}
        / {max}
        <Button size="sm" variant="ghost" isDisabled={page >= max} onPress={() => go(page + 1)}>
          <ChevronRight size={15} />下一页
        </Button>
        <Picker aria-label="缩放" value={zoom} onChange={(e) => Z(+e.target.value)}>
          {[0, 75, 100, 125, 150].map((z) => (
            <option key={z} value={z}>
              {z ? z + '%' : '适应宽度'}
            </option>
          ))}
        </Picker>
        <Button size="sm" variant="secondary" isDisabled={!(text || p.pages?.[page - 1])?.trim()}
          onPress={() => askFromRecord('从本页提炼研究问题、依据和局限。请标出待核实的信息。', [p.title, 'p.' + page, text || p.pages?.[page - 1]].join('\n'))}>
          <Sparkles size={15}/> AI 研读本页
        </Button>
        {p.pdfPath ? (
          <Action disabled={!!error} onClick={() => P(!plain)}>
            {plain ? 'PDF 视图' : '纯净文本'}
          </Action>
        ) : (
          <label>
            拖入或选择 PDF 补全原文
            <FieldInput
              hidden
              type="file"
              accept=".pdf"
              onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])}
            />
          </label>
        )}
      </div>
      <div ref={box} className="study-scroll" onScroll={() => S(undefined)}>
        {error}
        <div
          key={String(readable)}
          ref={sheet}
          className={readable ? 'study-text' : 'study-sheet'}
          style={readable ? { fontSize: (zoom || 100) * 0.17 } : {}}
        >
          {readable && (
            <>
              <small>
                {p.venue} · {p.year} / {page}
              </small>
              <h2>{p.title}</h2>
              {text || p.pages?.[page - 1] || '暂无可提取文字'}
            </>
          )}
        </div>
      </div>
      {pop && (
        <div
          className="study-pop study-bar"
          style={{ left: pop.x, top: pop.y }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {[
            ['explain', 'AI 解释/推导'],
            ['translate', '学术翻译'],
            ['chat', '追问 AI'],
            ['save', '高亮存入笔记'],
          ].map(([k, v]) => (
            <Action
              key={k}
              onClick={() => {
                action(k, pop.text)
                S(undefined)
                window.getSelection()?.removeAllRanges()
              }}
            >
              {v}
            </Action>
          ))}
        </div>
      )}
    </div>
  )
}
