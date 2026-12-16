export interface MindNode {
  id: string
  text: string
  children: MindNode[]
}

export interface LayoutNode {
  node: MindNode
  depth: number
  x: number
  y: number
  width: number
  height: number
  parentId?: string
  collapsed?: boolean
}

export interface LayoutEdge {
  fromX: number
  fromY: number
  toX: number
  toY: number
  depth: number
  targetId: string
}

export function markdownToTree(md: string, fallbackTitle = '未命名项目'): MindNode {
  const lines = md
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0)

  const root: MindNode = { id: 'n-0', text: fallbackTitle, children: [] }
  if (!lines.length) return root

  let counter = 1
  const nextId = () => 'n-' + counter++

  // Track active heading depth & bullet stack
  const stack: Array<{ level: number; node: MindNode }> = []
  let baseHeadingLevel = 1

  for (const raw of lines) {
    const trimmed = raw.trim()
    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    const bMatch = raw.match(/^(\s*)[-*+]\s+(.+)$/)

    if (hMatch) {
      const level = hMatch[1].length
      const text = hMatch[2].trim()
      if (stack.length === 0) {
        root.text = text
        baseHeadingLevel = level
        stack.push({ level: 0, node: root })
      } else {
        const relLevel = Math.max(1, level - baseHeadingLevel)
        const node: MindNode = { id: nextId(), text, children: [] }
        while (stack.length > 1 && stack[stack.length - 1].level >= relLevel) stack.pop()
        stack[stack.length - 1].node.children.push(node)
        stack.push({ level: relLevel, node })
      }
      continue
    }

    if (bMatch) {
      const indent = Math.floor(bMatch[1].length / 2)
      const text = bMatch[2].trim()
      if (stack.length === 0) {
        stack.push({ level: 0, node: root })
      }
      // Bullets live beneath the most recent non-bullet heading
      const headingDepth = stack.findLast((s) => s.level < 100)?.level ?? 0
      const level = 100 + headingDepth * 10 + indent
      const node: MindNode = { id: nextId(), text, children: [] }
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop()
      stack[stack.length - 1].node.children.push(node)
      stack.push({ level, node })
      continue
    }

    // Plain line fallback -> attach to root or current node
    if (stack.length === 0) {
      root.text = trimmed
      stack.push({ level: 0, node: root })
    } else {
      const node: MindNode = { id: nextId(), text: trimmed, children: [] }
      stack[stack.length - 1].node.children.push(node)
    }
  }

  return root
}

export function treeToMarkdown(root: MindNode): string {
  const out: string[] = [`# ${root.text}`]
  function walk(node: MindNode, depth: number) {
    for (const child of node.children) {
      if (depth === 1) {
        out.push(`## ${child.text}`)
      } else {
        const indent = '  '.repeat(Math.max(0, depth - 2))
        out.push(`${indent}- ${child.text}`)
      }
      walk(child, depth + 1)
    }
  }
  walk(root, 1)
  return out.join('\n')
}

export function cloneTree(node: MindNode): MindNode {
  return { id: node.id, text: node.text, children: node.children.map(cloneTree) }
}

export function findNode(root: MindNode, id: string): MindNode | null {
  if (root.id === id) return root
  for (const c of root.children) {
    const hit = findNode(c, id)
    if (hit) return hit
  }
  return null
}

export function addChildNode(root: MindNode, parentId: string, text = '新节点'): { tree: MindNode; createdId: string } {
  const copy = cloneTree(root)
  const createdId = 'n-' + Date.now().toString(36)
  const target = findNode(copy, parentId)
  if (target) target.children.push({ id: createdId, text, children: [] })
  return { tree: copy, createdId }
}

export function addSiblingNode(root: MindNode, nodeId: string, text = '新节点'): { tree: MindNode; createdId: string } {
  if (root.id === nodeId) return addChildNode(root, root.id, text)
  const copy = cloneTree(root)
  const createdId = 'n-' + Date.now().toString(36)
  function insert(parent: MindNode): boolean {
    const idx = parent.children.findIndex((c) => c.id === nodeId)
    if (idx >= 0) {
      parent.children.splice(idx + 1, 0, { id: createdId, text, children: [] })
      return true
    }
    return parent.children.some(insert)
  }
  insert(copy)
  return { tree: copy, createdId }
}

export function renameMindNode(root: MindNode, nodeId: string, text: string): MindNode {
  const copy = cloneTree(root)
  const target = findNode(copy, nodeId)
  if (target) target.text = text
  return copy
}

export function deleteMindNode(root: MindNode, nodeId: string): MindNode {
  if (root.id === nodeId) return root
  const copy = cloneTree(root)
  function remove(parent: MindNode): boolean {
    const idx = parent.children.findIndex((c) => c.id === nodeId)
    if (idx >= 0) {
      parent.children.splice(idx, 1)
      return true
    }
    return parent.children.some(remove)
  }
  remove(copy)
  return copy
}

function measureWidth(text: string, depth: number) {
  let units = 0
  for (const ch of text) units += ch.charCodeAt(0) > 255 ? 1.05 : 0.62
  const px = Math.ceil(units * (depth === 0 ? 15 : depth === 1 ? 14 : 13.5)) + (depth === 0 ? 46 : 40)
  return Math.min(280, Math.max(96, px))
}

export function layoutMindmap(
  root: MindNode,
  collapsedSet: Set<string>,
): { nodes: LayoutNode[]; edges: LayoutEdge[]; width: number; height: number } {
  const nodes: LayoutNode[] = []
  const edges: LayoutEdge[] = []
  const vGap = 16
  const hGap = 54
  const padX = 48
  const padY = 44

  const subtreeHeight = new Map<string, number>()
  function calcHeight(node: MindNode, depth: number): number {
    const h = depth === 0 ? 44 : depth === 1 ? 38 : 34
    const collapsed = collapsedSet.has(node.id)
    if (!node.children.length || collapsed) {
      subtreeHeight.set(node.id, h)
      return h
    }
    const childrenTotal =
      node.children.reduce((acc, c) => acc + calcHeight(c, depth + 1), 0) + (node.children.length - 1) * vGap
    const res = Math.max(h, childrenTotal)
    subtreeHeight.set(node.id, res)
    return res
  }

  const totalH = calcHeight(root, 0)
  let maxX = 0

  function place(node: MindNode, depth: number, x: number, topY: number, parent?: LayoutNode) {
    const w = measureWidth(node.text, depth)
    const h = depth === 0 ? 44 : depth === 1 ? 38 : 34
    const boxH = subtreeHeight.get(node.id) ?? h
    const y = topY + (boxH - h) / 2
    const collapsed = collapsedSet.has(node.id)
    const item: LayoutNode = { node, depth, x, y, width: w, height: h, parentId: parent?.node.id, collapsed }
    nodes.push(item)
    maxX = Math.max(maxX, x + w)

    if (parent) {
      edges.push({
        fromX: parent.x + parent.width,
        fromY: parent.y + parent.height / 2,
        toX: x,
        toY: y + h / 2,
        depth,
        targetId: node.id,
      })
    }

    if (!node.children.length || collapsed) return
    const childrenTotal =
      node.children.reduce((acc, c) => acc + (subtreeHeight.get(c.id) ?? 34), 0) + (node.children.length - 1) * vGap
    let cursorY = topY + (boxH - childrenTotal) / 2
    for (const child of node.children) {
      const ch = subtreeHeight.get(child.id) ?? 34
      place(child, depth + 1, x + w + hGap, cursorY, item)
      cursorY += ch + vGap
    }
  }

  place(root, 0, padX, padY)
  return {
    nodes,
    edges,
    width: Math.max(720, maxX + padX + 40),
    height: Math.max(460, totalH + padY * 2),
  }
}

export function projectNodes(markdown:string,title:string){
  const nodes=new Map<string,string>()
  function visit(node:MindNode){
    if(!nodes.has(node.text))nodes.set(node.text,node.id)
    node.children.forEach(visit)
  }
  visit(markdownToTree(markdown||'',title))
  return nodes
}
