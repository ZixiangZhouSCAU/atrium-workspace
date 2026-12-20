import { Picker } from '../../design-system/fields'
import { Action, FieldArea } from '../../design-system/actions'
import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, Link2, NotebookPen } from 'lucide-react'
import Modal from '../../components/Modal'
import type { Data } from '../../api'
import { useI18n } from '../../i18n'
import type { MindNode } from '../../utils/mindmap'
import './ProjectNotes.css'

type Props = {
  project: Data
  tree: MindNode
  selectedId: string
  notes: Record<string, string>
  journals: Data[]
  onSelect: (id: string) => void
  onChange: (notes: Record<string, string>) => void
  onClose: () => void
}

function indexTree(tree: MindNode) {
  const rows: { id: string; text: string; depth: number }[] = []
  const byText = new Map<string, string[]>()
  function visit(node: MindNode, depth: number) {
    rows.push({ id: node.id, text: node.text, depth })
    const ids = byText.get(node.text) ?? []
    ids.push(node.id)
    byText.set(node.text, ids)
    node.children.forEach((child) => visit(child, depth + 1))
  }
  visit(tree, 0)
  return { rows, byText }
}

export default function ProjectNotes({
  project,
  tree,
  selectedId,
  notes,
  journals,
  onSelect,
  onChange,
  onClose,
}: Props) {
  const { t } = useI18n()
  const editor = useRef<HTMLTextAreaElement>(null)
  const [detached, setDetached] = useState<string | null>(null)
  const { rows, byText } = useMemo(() => indexTree(tree), [tree])
  const current = rows.find((node) => node.id === selectedId) ?? tree
  const title = detached ?? current.text
  const value = Object.hasOwn(notes, title) ? notes[title] : ''
  const shared = (byText.get(title)?.length ?? 0) > 1
  const entries = Object.entries(notes).filter(([, body]) => body?.trim())
  const others = entries.filter(([name]) => name !== title)
  const unlinked = entries.map(([name]) => name).filter((name) => !byText.has(name))
  // Keep the editor selected when the last character of a detached note is removed.
  if (detached !== null && !unlinked.includes(detached)) unlinked.push(detached)

  const backlinks = useMemo(() => {
    const keys = [title, project.title, project.title + '#' + title].filter(Boolean)
    return new Set(journals.filter((j) => keys.some((key) => j.content?.includes('[[' + key + ']]'))))
  }, [title, project.title, journals])

  const related = useMemo(() => {
    const outbound = new Set(Array.from(value.matchAll(/\[\[([^\]]+)\]\]/g), (m) => m[1].trim()))
    return journals
      .filter((j) => backlinks.has(j) || outbound.has(j.date) || outbound.has(j.title))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  }, [value, backlinks, journals])

  function choose(id: string) {
    if (id.startsWith('note:')) setDetached(id.slice(5))
    else {
      setDetached(null)
      onSelect(id)
    }
    editor.current?.closest('[role=dialog]')?.scrollTo(0, 0)
  }

  return (
    <Modal title={t('Node notes', '节点笔记')} close={onClose} drawer>
      <div className="project-notes">
        <Picker
          aria-label={t('Choose node', '切换节点')}
          value={detached !== null ? 'note:' + detached : current.id}
          title={title}
          onChange={(e) => choose(e.target.value)}
        >
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              {'　'.repeat(Math.min(row.depth, 5))}
              {row.text}
            </option>
          ))}
          {unlinked.length > 0 && (
            <optgroup label={t('Detached notes', '未关联笔记')}>
              {unlinked.map((name) => (
                <option key={name} value={'note:' + name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </Picker>
        {detached !== null ? (
          <p role="status">
            {t('The original node is gone. Its note is still editable.', '原节点已不在大纲中，仍可编辑这条笔记。')}
          </p>
        ) : (
          shared && <p role="status">{t('Nodes with this name share a note.', '同名节点共用这条笔记。')}</p>
        )}
        <FieldArea
          ref={editor}
          key={title}
          aria-label={t('Note for ', '笔记内容 ') + title}
          placeholder={t(
            'Write a note. Link a journal with [[YYYY-MM-DD]].',
            '写下笔记，用 [[年-月-日]] 关联每日小记。',
          )}
          value={value}
          onChange={(e) => {
            const next = { ...notes, [title]: e.target.value }
            if (!e.target.value) delete next[title]
            onChange(next)
          }}
        />
        {!!related.length && (
          <div className="project-notes-group">
            <h3>
              <Link2 aria-hidden />
              {t('Related journal entries', '关联小记')}
            </h3>
            {related.map((j) => (
              <a key={j.id} href={'#journal/' + j.id}>
                <span>
                  <strong>{j.title || j.date}</strong>
                  <small>{j.title && j.title !== j.date ? j.date : j.content}</small>
                </span>
                <ArrowUpRight aria-hidden />
              </a>
            ))}
          </div>
        )}
        {!!others.length && (
          <div className="project-notes-group">
            <h3>
              <NotebookPen aria-hidden />
              {t('Other notes', '其他笔记')}
            </h3>
            {others.map(([name, body]) => {
              const id = byText.get(name)?.[0]
              return (
                <Action
                  type="button"
                  key={name}
                  onClick={() => {
                    choose(id ?? 'note:' + name)
                    requestAnimationFrame(() => editor.current?.focus({ preventScroll: true }))
                  }}
                >
                  <span>
                    <strong>{name}</strong>
                    <small>{body}</small>
                  </span>
                  {!id && <em>{t('Detached', '未关联')}</em>}
                  <ChevronRight aria-hidden />
                </Action>
              )
            })}
          </div>
        )}
      </div>
    </Modal>
  )
}
