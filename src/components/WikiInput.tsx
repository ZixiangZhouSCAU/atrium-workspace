import { Action, FieldInput } from '../design-system/actions'
import { useState, useRef, useLayoutEffect, useImperativeHandle, type Ref, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'

export interface LinkTarget {
  qualified?: string
  insert?: string
  label: string
  kind: string
  context?: string
  href: string
}
export type LinkCommand = { open: () => void }

export function WikiInput({
  value,
  targets,
  command,
  change,
  blur,
  keyDown,
  openInitially,
}: {
  value: string
  targets?: LinkTarget[]
  command?: Ref<LinkCommand>
  change: (value: string) => void
  blur: () => void
  keyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  openInitially: boolean
}) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState<{ start: number; end: number; query: string } | null>(null)
  const [index, select] = useState(0)
  const cursor = useRef<number | null>(null)
  function begin() {
    const el = input.current!
    el.focus()
    const start = el.selectionStart ?? value.length,
      end = el.selectionEnd ?? start
    const query = value.slice(start, end)
    const prefix = value.slice(0, start)
    const pos = prefix.endsWith('[[') ? start - 2 : start
    cursor.current = pos + 2 + query.length
    change(value.slice(0, pos) + '[[' + query + value.slice(end))
    select(0)
    setRange({ start: pos, end: cursor.current, query })
  }
  useImperativeHandle(command, () => ({ open: begin }))
  useLayoutEffect(() => {
    if (openInitially) {
      input.current!.setSelectionRange(value.length, value.length)
      begin()
    }
  }, [])
  useLayoutEffect(() => {
    if (cursor.current !== null) {
      input.current?.setSelectionRange(cursor.current, cursor.current)
      cursor.current = null
    }
  }, [value, range])
  function detect(el: HTMLInputElement) {
    const end = el.selectionStart ?? 0
    const match = el.value.slice(0, end).match(/\[\[([^\[\]]*)$/)
    select(0)
    setRange(match && targets ? { start: end - match[0].length, end, query: match[1] } : null)
  }
  const q = range?.query.trim().toLowerCase() || ''
  const words = q.split(/\s+/)
  const hits = range
    ? (targets || [])
        .map((item) => {
          const label = item.label.toLowerCase(),
            context = item.context?.toLowerCase() || ''
          const score = !q
            ? 1
            : label === q
              ? 6
              : label.startsWith(q)
                ? 5
                : label.includes(q)
                  ? 4
                  : words.every((w) => (label + ' ' + context).includes(w))
                    ? 3
                    : 0
          return { item, score }
        })
        .filter((x) => x.score)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
    : []
  function accept(label: string) {
    if (!range) return
    const link = '[[' + label + ']]'
    const suffix = value.slice(range.end)
    cursor.current = range.start + link.length
    change(value.slice(0, range.start) + link + (suffix.startsWith(']]') ? suffix.slice(2) : suffix))
    setRange(null)
  }
  useLayoutEffect(() => {
    const el = input.current,
      box = menu.current
    if (!el || !box) return
    function place() {
      const r = el!.getBoundingClientRect()
      const below = innerHeight - r.bottom - 12,
        above = r.top - 12
      const down = below >= Math.min(280, box!.scrollHeight) || below >= above
      Object.assign(box!.style, {
        left: Math.max(8, Math.min(r.left, innerWidth - box!.offsetWidth - 8)) + 'px',
        maxHeight: Math.max(0, Math.min(310, down ? below : above)) + 'px',
        top: down ? r.bottom + 5 + 'px' : 'auto',
        bottom: down ? 'auto' : innerHeight - r.top + 5 + 'px',
      })
    }
    place()
    box.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [range, index])
  return (
    <>
      <FieldInput
        ref={input}
        autoFocus
        className="sy-input"
        value={value}
        aria-expanded={!!range}
        role={targets ? 'combobox' : undefined}
        aria-controls={range ? 'wiki-options' : undefined}
        aria-activedescendant={range && hits[index] ? 'wiki-' + index : undefined}
        onChange={(e) => {
          change(e.target.value)
          detect(e.target)
        }}
        onClick={(e) => detect(e.currentTarget)}
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) detect(e.currentTarget)
        }}
        onBlur={() => {
          if (range && !range.query) change(value.slice(0, range.start) + value.slice(range.end))
          blur()
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (targets && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault()
            e.stopPropagation()
            begin()
            return
          }
          if (range) {
            if (e.key === 'Escape') {
              e.preventDefault()
              if (!range.query) {
                cursor.current = range.start
                change(value.slice(0, range.start) + value.slice(range.end))
              }
              setRange(null)
              return
            }
            if (hits.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
              e.preventDefault()
              select((index + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length)
              return
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault()
              const label = hits[index]?.item.insert || hits[index]?.item.label || range.query.trim()
              if (label) accept(label)
              return
            }
          }
          keyDown(e)
        }}
      />
      {range &&
        createPortal(
          <div
            className="wiki-menu"
            ref={menu}
            id="wiki-options"
            role="listbox"
            onMouseDown={(e) => e.preventDefault()}
          >
            {hits.map(({ item }, i) => (
              <Action
                type="button"
                tabIndex={-1}
                key={item.href + item.label}
                role="option"
                id={'wiki-' + i}
                aria-selected={i === index}
                onClick={() => accept(item.insert || item.label)}
              >
                <span>{item.label}</span>
                <small>{item.context || item.kind}</small>
              </Action>
            ))}
            {!hits.length && <div>{t('No matches', '没有匹配项')}</div>}
          </div>,
          document.body,
        )}
    </>
  )
}
