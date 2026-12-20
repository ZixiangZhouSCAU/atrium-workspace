import type { Data } from '../../api'
import { markdownToTree, treeToMarkdown, type MindNode } from '../../utils/mindmap'
export function flatten(tree: MindNode): MindNode[] {
  return [tree, ...tree.children.flatMap(flatten)]
}

// Existing notes and manual positions are keyed by label. Never replace an existing
// target or steal shared notes when one of two identically named nodes is renamed.
export function renameData(project: Data, before: MindNode[], after: MindNode[], from: string, to: string) {
  const patch: Data = {}
  if (!from || !to || from === to || after.some((n) => n.text === from) || before.some((n) => n.text === to))
    return patch
  for (const key of ['nodeNotes', 'nodePositions']) {
    const map = project[key] || {}
    if (Object.hasOwn(map, from) && !Object.hasOwn(map, to)) {
      patch[key] = { ...map, [to]: map[from] }
      delete patch[key][from]
    }
  }
  return patch
}

// Keep unchanged lines (including Markdown syntax and blank separators) whenever
// the edited tree can still be represented using the existing outline structure.
export function editMarkdown(markdown: string, before: MindNode[], tree: MindNode) {
  const lines = markdown.split(/\r?\n/)
  const indices = lines.flatMap((line, i) => (line.trim() ? [i] : []))
  const expected = flatten(tree)
  if (before.length === indices.length) {
    const byId = new Map(before.map((node, i) => [node.id, { node, line: indices[i] }]))
    const retained = new Set(expected.map((n) => n.id))
    for (const [id, entry] of byId) if (!retained.has(id)) lines[entry.line] = ''
    const canonical = treeToMarkdown(tree).split('\n')
    for (let i = expected.length - 1; i >= 0; i--) {
      const n = expected[i],
        existing = byId.get(n.id)
      if (!existing) {
        const previous = byId.get(expected[i - 1]?.id)
        if (previous) lines.splice(previous.line + 1, 0, canonical[i])
      } else if (n.text !== existing.node.text) {
        const raw = lines[existing.line].trimEnd()
        if (raw.endsWith(existing.node.text)) lines[existing.line] = raw.slice(0, -existing.node.text.length) + n.text
      }
    }
    const candidate = lines.join(markdown.includes('\r\n') ? '\r\n' : '\n')
    if (treeToMarkdown(markdownToTree(candidate)) === canonical.join('\n')) return candidate
  }
  return treeToMarkdown(tree)
}

export function renameProject(project: Data, title: string) {
  if (project.title === title || !project.markdown) return {}
  const tree = markdownToTree(project.markdown)
  if (tree.text !== project.title) return {}
  const after = { ...tree, text: title }
  return {
    markdown: editMarkdown(project.markdown, flatten(tree), after),
    ...renameData(project, flatten(tree), flatten(after), tree.text, title),
  }
}
