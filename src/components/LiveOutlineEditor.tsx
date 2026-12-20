import { Action, FieldInput, FieldArea } from '../design-system/actions'
import { WikiInput, type LinkTarget, type LinkCommand } from './WikiInput'
import { useLayoutEffect, useReducer, useRef, useImperativeHandle, type Ref, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'

interface Block {
  kind: 'h1' | 'h2' | 'h3' | 'bullet' | 'text'
  indent: number
  text: string
  raw: string
}

function parseLine(raw: string): Block {
  const norm = raw.replace(/\t/g, '  ')
  const h1 = norm.match(/^#\s+(.*)$/)
  if (h1) return { kind: 'h1', indent: 0, text: h1[1], raw }
  const h2 = norm.match(/^##\s+(.*)$/)
  if (h2) return { kind: 'h2', indent: 0, text: h2[1], raw }
  const h3 = norm.match(/^###\s+(.*)$/)
  if (h3) return { kind: 'h3', indent: 0, text: h3[1], raw }
  const bullet = norm.match(/^(\s*)[-*+]\s+(.*)$/)
  if (bullet) return { kind: 'bullet', indent: Math.floor(bullet[1].length / 2), text: bullet[2], raw }
  return { kind: 'text', indent: 0, text: norm.trim(), raw }
}

function renderInline(text: string, onWikiClick?: (label: string) => void): ReactNode[] {
  const tokens = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`)/g)
  return tokens.map((tok, i) => {
    if (tok.startsWith('[[') && tok.endsWith(']]')) {
      const target = tok.slice(2, -2)
      return (
        <span
          key={i}
          role="button"
          tabIndex={0}
          className="wiki-pill cursor-pointer"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              e.stopPropagation()
              onWikiClick?.(target)
            }
          }}
          onClick={(e) => {
            e.stopPropagation()
            onWikiClick?.(target)
          }}
        >
          {target}
        </span>
      )
    }
    if (tok.startsWith('**') && tok.endsWith('**')) return <strong key={i}>{tok.slice(2, -2)}</strong>
    if (tok.startsWith('`') && tok.endsWith('`'))
      return (
        <code key={i} className="inline-code">
          {tok.slice(1, -1)}
        </code>
      )
    return <span key={i}>{tok}</span>
  })
}

function ProjectOutline({
  tasks,
  markdown,
  targets,
  linkCommand,
  onChange,
  activeNodeText,
  onSelectLineText,
  onWikiClick,
}: {
  tasks?: boolean
  targets?: LinkTarget[]
  linkCommand?: Ref<LinkCommand>
  markdown: string
  onChange: (nextMd: string) => void
  activeNodeText?: string
  onSelectLineText?: (text: string) => void
  onWikiClick?: (label: string) => void
}) {
  const { t } = useI18n()
  const lines = markdown || targets ? markdown.split(/\r?\n/) : [t('# Untitled Topic', '# 未命名主题')]
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null)

  const currentInput = useRef<LinkCommand>(null)
  const [opening, setOpening] = useState(false)
  useImperativeHandle(linkCommand, () => ({
    open() {
      if (currentInput.current) currentInput.current.open()
      else {
        setOpening(true)
        setFocusedIdx(lines.length - 1)
      }
    },
  }))
  function updateLine(idx: number, nextRaw: string) {
    const copy = [...lines]
    copy[idx] = nextRaw
    onChange(copy.join('\n'))
  }

  function insertAfter(idx: number) {
    const cur = parseLine(lines[idx] || '')
    const task = tasks && /^\[[ xX]\]\s/.test(cur.text)
    const prefix = cur.kind === 'bullet' ? '  '.repeat(cur.indent) + (task ? '- [ ] ' : '- ') : cur.kind === 'h2' ? '- ' : '## '
    const copy = [...lines]
    copy.splice(idx + 1, 0, prefix)
    onChange(copy.join('\n'))
    setFocusedIdx(idx + 1)
  }

  function indentLine(idx: number, delta: 1 | -1) {
    const cur = lines[idx] || ''
    if (delta === 1) {
      if (cur.startsWith('## ')) updateLine(idx, '- ' + cur.slice(3))
      else if (/^\s*[-*+]\s/.test(cur)) updateLine(idx, '  ' + cur)
      else if (!cur.startsWith('# ')) updateLine(idx, '- ' + cur)
    } else {
      if (cur.startsWith('  - ')) updateLine(idx, cur.slice(2))
      else if (cur.startsWith('- ')) updateLine(idx, '## ' + cur.slice(2))
    }
  }

  function removeLine(idx: number) {
    if (lines.length <= 1) return
    const copy = [...lines]
    copy.splice(idx, 1)
    onChange(copy.join('\n'))
    setFocusedIdx(Math.max(0, idx - 1))
  }

  return (
    <div className="siyuan-editor">
      {lines.map((raw, idx) => {
        const block = parseLine(raw)
        const task = tasks && block.text.match(/^\[([ xX])\]\s*(.*)$/)
        const isEditing = focusedIdx === idx
        const isSelected = activeNodeText && block.text === activeNodeText
        const padLeft = block.kind === 'bullet' ? 14 + block.indent * 20 : 0

        if (isEditing) {
          return (
            <div key={idx} className={`sy-block sy-${block.kind} editing`} style={{ paddingLeft: padLeft }}>
              <WikiInput
                value={raw}
                targets={targets}
                command={currentInput}
                openInitially={opening}
                change={(v) => updateLine(idx, v)}
                blur={() => {
                  setOpening(false)
                  setFocusedIdx(null)
                }}
                keyDown={(e) => {
                  setOpening(false)
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    insertAfter(idx)
                  } else if (e.key === 'Tab') {
                    e.preventDefault()
                    indentLine(idx, e.shiftKey ? -1 : 1)
                  } else if (e.key === 'Backspace' && !raw.trim() && lines.length > 1) {
                    e.preventDefault()
                    removeLine(idx)
                  } else if (e.key === 'Escape') {
                    setFocusedIdx(null)
                  }
                }}
              />
            </div>
          )
        }

        return (
          <div
            key={idx}
            className={`sy-block sy-${block.kind} ${isSelected ? 'active-node' : ''}`}
            style={{ paddingLeft: padLeft }}
            tabIndex={tasks ? 0 : undefined}
            onKeyDown={(e) => {
              if (tasks && e.key === 'Enter' && e.target === e.currentTarget) e.currentTarget.click()
            }}
            onClick={() => {
              if (block.text) onSelectLineText?.(block.text)
              setFocusedIdx(idx)
            }}
          >
            {task ? (
              <FieldInput type="checkbox" checked={task[1] !== ' '}
                aria-label={task[2] || t('Task','待办')}
                onClick={e=>e.stopPropagation()}
                onChange={e=>updateLine(idx,raw.replace(/\[[ xX]\]/,e.target.checked?'[x]':'[ ]'))}/>
            ) : block.kind === 'bullet' && <span className="sy-dot" />}
            <div className="sy-rendered">
              {block.text ? (
                renderInline(task ? task[2] : block.text, onWikiClick)
              ) : (
                <span className="text-[var(--muted)] opacity-60">{'\u00a0'}</span>
              )}
            </div>
          </div>
        )
      })}
      {tasks && <Action type="button" className="sy-task-add" onClick={()=>{
        onChange([...lines,'- [ ] '].join('\n'))
        setFocusedIdx(lines.length)
      }}>{t('Add task','添加待办')}</Action>}
      <Action
        type="button"
        className="sy-add-line"
        onClick={() => {
          const next = [...lines, targets ? '' : t('- New node', '- 新节点')]
          onChange(next.join('\n'))
          setFocusedIdx(next.length - 1)
        }}
      >
        {tasks ? t('Add line','添加内容') : t('+ Add block', '+ 新增内容块')}
      </Action>
    </div>
  )
}

type Props = Parameters<typeof ProjectOutline>[0] & {
  journal?: boolean
  toolbar?: (format: (token: string) => void, source: boolean, toggle: () => void) => ReactNode
}
export default function LiveOutlineEditor(props: Props) {
  return props.journal ? <JournalBlocks {...props} /> : <ProjectOutline {...props} />
}

const fence = '```'
export function splitBlocks(md: string) {
  const blocks: string[] = []
  let inside = false
  for (const line of md.split(/\r?\n/)) {
    if (inside) {
      blocks[blocks.length - 1] += '\n' + line
      if (line.trim() === fence) inside = false
    } else {
      blocks.push(line)
      inside = line.trimStart().startsWith(fence)
    }
  }
  return blocks
}
function inline(s: string, jump: Props['onWikiClick']): ReactNode {
  return s
    .split(/(`[^`]+`|\[\[[^\]]+\]\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*|~~.+?~~|==.+?==)/g)
    .map((v, i) => {
      if (i % 2 === 0) return v
      if (v.startsWith('[[')) return renderInline(v, jump)
      if (v.startsWith('['))
        return (
          <a
            key={i}
            href={v.slice(v.indexOf('](') + 2, -1)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            {v.slice(1, v.indexOf(']('))}
          </a>
        )
      if (v.startsWith('`'))
        return (
          <code className="inline-code" key={i}>
            {v.slice(1, -1)}
          </code>
        )
      const Tag = v.startsWith('**') ? 'strong' : v.startsWith('*') ? 'em' : v.startsWith('~') ? 'del' : 'mark'
      const n = Tag === 'em' ? 1 : 2
      return <Tag key={i}>{inline(v.slice(n, -n), jump)}</Tag>
    })
}
const commands = [
  ['一级标题', '# '],
  ['二级标题', '## '],
  ['三级标题', '### '],
  ['无序列表', '- '],
  ['有序列表', '1. '],
  ['待办事项', '- [ ] '],
  ['引用块', '> '],
  ['代码块', fence],
  ['分割线', '---'],
  ['双链', '[['],
]
const prefix = /^([ \t]*)(#{1,4}|>|[-+*](?: \[[ xX]\])?|\d+\.)[ \t]/
function JournalBlocks({ markdown, onChange, targets = [], linkCommand, onWikiClick, toolbar }: Props) {
  const [source, mode] = useState(false)
  const blocks = source ? [markdown] : splitBlocks(markdown)
  const [active, set] = useState(-1)
  const input = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<number[]>([])
  const [, refresh] = useReducer((n) => n + 1, 0)
  const [menu, show] = useState<null | { start: number; end: number; wiki: boolean; q: string }>(null)
  const [choice, choose] = useState(0)
  const options = menu?.wiki
    ? targets
        .filter((x) =>
          menu.q
            .toLowerCase()
            .trim()
            .split(/\s+/)
            .every((w) => (x.label + ' ' + (x.context || '')).toLowerCase().includes(w)),
        )
        .sort((a, b) => Number(b.label.startsWith(menu.q)) - Number(a.label.startsWith(menu.q)))
        .slice(0, 8)
        .map((x) => [x.label, x.insert || x.label, x.context || x.kind])
    : commands
  function focus(i: number, pos = blocks[i].length, end = pos) {
    pending.current = [pos, end]
    set(i)
    show(null)
    refresh()
  }
  function replace(i: number, parts: string[], pos: number, end = pos) {
    const copy = blocks.slice()
    copy.splice(i, 1, ...parts)
    onChange(copy.join('\n'))
    focus(i + parts.length - 1, pos, end)
  }
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    const size = () => {
      el.style.height = '0px'
      el.style.height = el.scrollHeight + 2 + 'px'
    }
    size()
    if (pending.current.length) {
      const [a, b] = pending.current
      pending.current = []
      el.focus()
      el.setSelectionRange(a, b)
      el.scrollIntoView({ block: 'nearest' })
    }
    const observer = new ResizeObserver(size)
    observer.observe(el.parentElement!)
    return () => observer.disconnect()
  })
  useLayoutEffect(() => {
    document.querySelector('.journal-options [aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [choice, menu])
  function detect(v: string, end: number) {
    const left = v.slice(0, end),
      m = left.match(/\[\[([^\[\]\n]*)$/)
    choose(0)
    show(
      m
        ? { wiki: true, start: end - m[0].length, end, q: m[1] }
        : !source && left === '/'
          ? { wiki: false, start: 0, end, q: '' }
          : null,
    )
  }
  function format(token: string, slash = false) {
    const i = active < 0 || active >= blocks.length ? blocks.length - 1 : active,
      v = blocks[i],
      el = input.current
    let a = slash ? 0 : (el?.selectionStart ?? v.length),
      b = slash ? 1 : (el?.selectionEnd ?? a)
    if (token === '[[' || token === '*' || token === '**') {
      if (token === '[[' && menu?.wiki && menu.end === a && a === b) {
        focus(i, a)
        detect(v, a)
        return
      }
      const sel = slash ? '' : v.slice(a, b),
        pos = a + token.length
      const next = v.slice(0, a) + token + sel + (token === '[[' ? '' : token) + v.slice(b)
      replace(i, [next], token === '[[' ? pos + sel.length : pos, pos + sel.length)
      if (token === '[[') detect(next, pos + sel.length)
      return
    }
    if (!source && v.trimStart().startsWith(fence)) {
      if (token === fence) return focus(i, v.indexOf('\n') + 1)
      return replace(i, [v, token], token.length)
    }
    const start = source ? v.slice(0, a).lastIndexOf('\n') + 1 : 0
    const stop = source ? v.indexOf('\n', b) : -1
    const raw = v.slice(start, stop < 0 ? undefined : stop).slice(slash ? 1 : 0)
    const body = token === fence ? raw : raw.replace(prefix, '')
    if (token === '---') return replace(i, ['---', body], 0)
    const next = token === fence ? fence + '\n' + body + '\n' + fence : token + body
    replace(
      i,
      [v.slice(0, start) + next + (stop < 0 ? '' : v.slice(stop))],
      start + (token === fence ? 4 : next.length),
    )
  }
  useImperativeHandle(linkCommand, () => ({ open: () => format('[[') }))
  function accept(idx: number) {
    if (!menu) return
    if (!menu.wiki) return format(options[idx][1], true)
    const label = options[idx]?.[1] || menu.q.trim()
    if (!label) return
    const v = blocks[active]
    replace(
      active,
      [v.slice(0, menu.start) + '[[' + label + ']]' + v.slice(menu.end).replace(/^\]\]/, '')],
      menu.start + 4 + label.length,
    )
  }
  function bottom() {
    const last = blocks.length - 1
    if (!source && blocks[last]) replace(last, [blocks[last], ''], 0)
    else focus(last)
  }
  return (
    <>
      {toolbar?.(format, source, () => {
        mode(!source)
        show(null)
        if (source) set(-1)
        else {
          const offset = active < 0 ? 0 : blocks.slice(0, active).reduce((n, s) => n + s.length + 1, 0)
          focus(0, offset + (input.current?.selectionStart ?? 0))
        }
      })}
      <div
        className="siyuan-editor journal-blocks"
        onClick={(e) => {
          if (e.target === e.currentTarget) bottom()
        }}
      >
        {blocks.map((v, i) => {
          const m = v.match(prefix),
            pre = m?.[0] || '',
            marker = m?.[2] || '',
            body = v.slice(pre.length)
          const list = /^[-+*\d]/.test(marker),
            task = marker.includes('['),
            code = v.trimStart().startsWith(fence),
            rule = /^(---|\*\*\*)$/.test(v.trim())
          const kind = code
            ? 'code'
            : marker.startsWith('#')
              ? 'h' + marker.length
              : marker === '>'
                ? 'quote'
                : list
                  ? 'bullet'
                  : 'text'
          const lines = v.split('\n')
          if (source || active === i)
            return (
              <div key={i} className={'journal-edit ' + (source || code ? 'mono' : '')}>
                <FieldArea
                  rows={1}
                  ref={input}
                  className="sy-input"
                  value={v}
                  aria-label={source ? 'Markdown 源码' : '编辑块'}
                  onBlur={() => {
                    if (!source) set((current) => (current === i ? -1 : current))
                    show(null)
                  }}
                  onChange={(e) => {
                    const value = e.target.value
                    if (!source && !code && value.trim() === fence) {
                      return replace(i, [value + '\n' + fence], value.length)
                    }
                    const copy = blocks.slice()
                    copy[i] = value
                    onChange(copy.join('\n'))
                    if (!code || source || menu?.wiki) detect(value, e.target.selectionStart)
                  }}
                  onKeyUp={(e) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
                    const el = e.currentTarget
                    if (menu && (el.selectionStart !== menu.end || el.selectionEnd !== menu.end)) show(null)
                  }}
                  onClick={(e) => {
                    if (!code || source) detect(v, e.currentTarget.selectionStart)
                  }}
                  onPaste={(e) => {
                    const s = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
                    if (code || source || !s.includes('\n')) return
                    e.preventDefault()
                    const el = e.currentTarget,
                      before = v.slice(0, el.selectionStart),
                      right = v.slice(el.selectionEnd)
                    const left = before && s.trimStart().startsWith(fence) ? before + '\n' + s : before + s
                    const parts = splitBlocks(left)
                    if (right && parts.at(-1)?.trimStart().startsWith(fence)) parts.push('')
                    const pos = parts.at(-1)!.length
                    parts[parts.length - 1] += right
                    replace(i, parts, pos)
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    const k = e.key,
                      el = e.currentTarget,
                      a = el.selectionStart,
                      b = el.selectionEnd,
                      ctrl = e.ctrlKey || e.metaKey
                    if (ctrl && k.toLowerCase() === 'k') {
                      e.preventDefault()
                      e.stopPropagation()
                      format('[[')
                      return
                    }
                    if (menu && !(ctrl && k === 'Enter') && ['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(k)) {
                      e.preventDefault()
                      if (k === 'Escape') show(null)
                      else if (k === 'Enter' || k === 'Tab') {
                        if (!options.length && !menu.q.trim()) show(null)
                        else accept(choice)
                      }
                      else if (options.length)
                        choose((choice + (k === 'ArrowUp' ? -1 : 1) + options.length) % options.length)
                      return
                    }
                    if (source) return
                    if (k === 'Escape') {
                      el.blur()
                      return
                    }
                    if (k === 'Enter') {
                      if (code && !ctrl) {
                        if (lines.length > 1 && lines.at(-1)?.trim() === fence && a > v.lastIndexOf('\n')) {
                          e.preventDefault()
                          replace(i, [v, ''], 0)
                        }
                        return
                      }
                      e.preventDefault()
                      if (code)
                        return replace(
                          i,
                          [lines.length > 1 && lines.at(-1)?.trim() === fence ? v : v + '\n' + fence, ''],
                          0,
                        )
                      if ((list || marker === '>') && !body.trim()) return replace(i, [''], 0)
                      const next =
                        list && a >= pre.length
                          ? pre.replace(/\d+\./, (n) => Number(n.slice(0, -1)) + 1 + '.').replace(/\[x\]/i, '[ ]')
                          : ''
                      replace(i, [v.slice(0, a), next + v.slice(b)], next.length)
                    } else if (k === 'Tab' && list) {
                      e.preventDefault()
                      const next = e.shiftKey ? v.replace(/^( {1,2}|\t)/, '') : '  ' + v
                      replace(i, [next], Math.max(0, a + next.length - v.length))
                    } else if (k === 'Backspace' && !a && !b) {
                      e.preventDefault()
                      if (pre || rule || code)
                        replace(
                          i,
                          [
                            code
                              ? lines.slice(1, lines.at(-1)?.trim() === fence ? -1 : undefined).join('\n')
                              : rule
                                ? ''
                                : body,
                          ],
                          0,
                        )
                      else if (i) {
                        const copy = blocks.slice()
                        const previous = blocks[i - 1]
                        if (previous.trimStart().startsWith(fence)) {
                          if (!v) {
                            copy.splice(i, 1)
                            onChange(copy.join('\n'))
                          }
                          return focus(i - 1, previous.lastIndexOf('\n'))
                        }
                        copy.splice(i - 1, 2, blocks[i - 1] + v)
                        onChange(copy.join('\n'))
                        focus(i - 1, blocks[i - 1].length)
                      }
                    } else if ((k === 'ArrowUp' || k === 'ArrowDown') && a === b && !e.shiftKey) {
                      const up = k === 'ArrowUp',
                        j = i + (up ? -1 : 1)
                      if (blocks[j] === undefined) return
                      // Measure soft wraps using the textarea's own typography.
                      const mirror = document.createElement('div'),
                        style = getComputedStyle(el)
                      Object.assign(mirror.style, {
                        position: 'fixed',
                        visibility: 'hidden',
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                        width: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 'px',
                        font: style.font,
                        lineHeight: style.lineHeight,
                      })
                      document.body.append(mirror)
                      mirror.textContent = v.slice(0, a) + '\u200b'
                      const h = mirror.offsetHeight
                      mirror.textContent = v + '\u200b'
                      const boundary = up ? h <= parseFloat(style.lineHeight) + 1 : h >= mirror.offsetHeight
                      mirror.remove()
                      if (boundary) {
                        e.preventDefault()
                        focus(j, up ? blocks[j].length : 0)
                      }
                    }
                  }}
                />
                {menu && (
                  <div className="wiki-menu journal-options" onMouseDown={(e) => e.preventDefault()}>
                    {options.map(([label, , sub], j) => (
                      <Action key={j} aria-selected={choice === j} onClick={() => accept(j)}>
                        <span>{label}</span>
                        <small>{sub}</small>
                      </Action>
                    ))}
                    {!options.length && <div>回车创建双链</div>}
                  </div>
                )}
              </div>
            )
          return (
            <div
              key={i}
              className={'sy-block sy-' + kind}
              style={{ paddingLeft: list ? 14 + (m?.[1].replace(/\t/g, '  ').length || 0) * 10 : undefined }}
              onClick={() => focus(i, code && lines.length > 1 ? v.indexOf('\n') + 1 : v.length)}
            >
              {task ? (
                <FieldInput
                  type="checkbox"
                  checked={/x/i.test(marker)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => {
                    const copy = blocks.slice()
                    copy[i] = pre.replace(/\[.\]/, /x/i.test(marker) ? '[ ]' : '[x]') + body
                    onChange(copy.join('\n'))
                  }}
                />
              ) : list ? (
                /\d/.test(marker) ? (
                  marker
                ) : (
                  <span className="sy-dot" />
                )
              ) : null}
              <div className="sy-rendered">
                {rule ? (
                  <hr />
                ) : code ? (
                  <>
                    <small>{lines[0].trim().slice(3) || 'text'}</small>
                    <pre>{lines.slice(1, lines.at(-1)?.trim() === fence ? -1 : undefined).join('\n')}</pre>
                  </>
                ) : (
                  inline(body || '\u00a0', onWikiClick)
                )}
              </div>
            </div>
          )
        })}
        {!source && <div className="journal-tail" onClick={bottom} />}
      </div>
    </>
  )
}
