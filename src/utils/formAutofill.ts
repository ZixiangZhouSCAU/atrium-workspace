import JSZip from 'jszip'
import * as XLSX from 'xlsx'

type Values = Map<string, string>
export type Template = { name: string; fields: string[]; exportFile: (values: Values) => Promise<Blob> }
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const xml = (s: string) => {
  const doc = new DOMParser().parseFromString(s, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('无法解析文档')
  return doc
}
const nodes = (el: Document | Element, name: string) => Array.from(el.getElementsByTagNameNS('*', name))
const serialize = (doc: Document) => new XMLSerializer().serializeToString(doc)
const token = /\{\{\s*([^{}]+?)\s*\}\}/g
const clean = (s: string) =>
  s
    .trim()
    .replace(/[：:]\s*$/, '')
    .trim()
const label = (s: string) =>
  s.length <= 40 &&
  !/[{}]/.test(s) &&
  !/^(.+登记表|字段|填写内容|序号)$/.test(s) &&
  /[a-zA-Z\u3400-\u9fff]/.test(s)
const pack = (zip: JSZip) => zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function custom(text: string, name = '自定义表单.docx'): Template {
  const fields = [
    ...new Set(
      text
        .split(/[\n,，、;；\t]+/)
        .map(clean)
        .filter(Boolean),
    ),
  ]
  return {
    name,
    fields,
    async exportFile(values) {
      const zip = new JSZip()
      zip.file(
        '[Content_Types].xml',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      )
      zip.file(
        '_rels/.rels',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
          rel +
          '/officeDocument" Target="word/document.xml"/></Relationships>',
      )
      const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      const p = (s: string) => '<w:p><w:pPr><w:spacing w:before="120" w:after="120"/><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">' + escape(s) + '</w:t></w:r></w:p>'
      const lines = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
        .map((k) => '<w:' + k + ' w:val="single" w:sz="4" w:color="D7E2F2"/>')
        .join('')
      const rows = fields
        .map(
          (f) =>
            '<w:tr>' + [f, values.get(f) || ''].map((s,i) => '<w:tc><w:tcPr><w:shd w:fill="'+(i?'FFFFFF':'EDF4FF')+'"/><w:vAlign w:val="center"/></w:tcPr>' + p(s) + '</w:tc>').join('') + '</w:tr>',
        )
        .join('')
      zip.file(
        'word/document.xml',
        '<w:document xmlns:w="' +
          word +
          '"><w:body>' +
          p(name.slice(0, -5)) +
          '<w:tbl><w:tblPr><w:jc w:val="center"/><w:tblBorders>' +
          lines +
          '</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="2800"/><w:gridCol w:w="6000"/></w:tblGrid>' +
          rows +
          '</w:tbl><w:p/><w:sectPr/></w:body></w:document>',
      )
      return pack(zip)
    },
  }
}
async function read(zip: JSZip, path: string) {
  const entry = zip.file(path)
  if (!entry) throw Error('文档结构不完整或已加密')
  return xml(await entry.async('string'))
}
async function docx(zip: JSZip, name: string): Promise<Template> {
  const path = 'word/document.xml',
    doc = await read(zip, path)
  const fields = new Set<string>(),
    writes: ((v: Values) => void)[] = []
  const content = (e: Element) =>
    nodes(e, 't')
      .map((t) => t.textContent)
      .join('')
  for (const p of nodes(doc, 'p')) {
    const runs = nodes(p, 't'),
      original = runs.map((t) => t.textContent || '')
    const matches = [...original.join('').matchAll(token)]
    for (const m of matches) fields.add(m[1])
    // Work backwards so earlier offsets survive replacements across Word runs.
    if (matches.length)
      writes.push((values) => {
        const parts = original.slice()
        for (const m of matches.slice().reverse()) {
          let offset = 0
          original.forEach((text, i) => {
            const from = m.index - offset,
              to = from + m[0].length
            if (from < text.length && to > 0)
              parts[i] =
                parts[i].slice(0, Math.max(0, from)) +
                (from >= 0 ? values.get(m[1]) || '' : '') +
                parts[i].slice(to)
            offset += text.length
          })
        }
        runs.forEach((r, i) => (r.textContent = parts[i]))
      })
  }
  for (const row of nodes(doc, 'tr')) {
    const cells = Array.from(row.children).filter((c) => c.localName === 'tc')
    const below = Array.from(row.nextElementSibling?.children ?? []).filter((c) => c.localName === 'tc')
    const header =
      cells.length > 1 &&
      cells.length === below.length &&
      cells.every((c) => label(clean(content(c)))) &&
      below.every((c) => !content(c).trim())
    cells.forEach((c, i) => {
      const key = clean(content(c)),
        target = header ? below[i] : cells[i + 1]
      if (!label(key) || !target || content(target).trim() || nodes(target, 'drawing').length) return
      const p = nodes(target, 'p')[0]
      if (!p) return
      fields.add(key)
      const run = doc.createElementNS(p.namespaceURI, 'w:r'),
        t = doc.createElementNS(p.namespaceURI, 'w:t')
      run.append(t)
      p.append(run)
      writes.push((v) => {
        t.textContent = v.get(key) || ''
      })
    })
  }
  return {
    name,
    fields: [...fields],
    async exportFile(v) {
      writes.forEach((write) => write(v))
      zip.file(path, serialize(doc))
      return pack(zip)
    },
  }
}

async function excel(zip: JSZip, bytes: ArrayBuffer, name: string): Promise<Template> {
  const book = XLSX.read(bytes),
    manifest = await read(zip, 'xl/workbook.xml'),
    rels = await read(zip, 'xl/_rels/workbook.xml.rels')
  const fields = new Set<string>(),
    writes: ((v: Values) => void)[] = []
  for (const sheet of nodes(manifest, 'sheet')) {
    const ws = book.Sheets[sheet.getAttribute('name')!]
    const id = sheet.getAttributeNS(rel, 'id')
    const target = nodes(rels, 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target')
    if (!ws || !target || sheet.getAttribute('state')?.includes('idden')) continue
    const path = new URL(target, 'https://local/xl/').pathname.slice(1)
    const doc = await read(zip, path),
      ns = doc.documentElement.namespaceURI
    const cells = new Map(nodes(doc, 'c').map((c) => [c.getAttribute('r'), c]))
    const edits = new Map<string, (v: Values) => string>()
    const rows = new Map(nodes(doc, 'row').map((r) => [Number(r.getAttribute('r')), r]))
    const byRow = new Map<number, string[]>()
    for (const addr of Object.keys(ws).filter((a) => !a.startsWith('!'))) {
      const { r } = XLSX.utils.decode_cell(addr)
      if (!byRow.has(r)) byRow.set(r, [])
      byRow.get(r)!.push(addr)
    }
    const headers = new Set(
      [...byRow]
        .filter(
          ([r, keys]) =>
            keys.length > 1 &&
            !byRow.has(r + 1) &&
            keys.every((k) => typeof ws[k].v === 'string' && label(clean(ws[k].v))),
        )
        .map(([r]) => r),
    )
    for (const addr of Object.keys(ws)) {
      const cell = ws[addr]
      if (addr.startsWith('!') || cell.f || typeof cell.v !== 'string') continue
      const text: string = cell.v,
        matches = [...text.matchAll(token)]
      if (matches.length) {
        matches.forEach((m) => fields.add(m[1]))
        edits.set(addr, (v) => text.replace(token, (_, key) => v.get(key) || ''))
        continue
      }
      const key = clean(text)
      if (!label(key)) continue
      const pos = XLSX.utils.decode_cell(addr)
      const merged = ws['!merges']?.find((m) => m.s.r === pos.r && m.s.c === pos.c)
      const dest = headers.has(pos.r)
        ? { r: pos.r + 1, c: pos.c }
        : { r: pos.r, c: (merged?.e.c ?? pos.c) + 1 }
      const next = XLSX.utils.encode_cell(dest)
      if (ws[next]?.f || String(ws[next]?.v ?? '').trim()) continue
      fields.add(key)
      edits.set(next, (v) => v.get(key) || '')
      if (!cells.has(next)) {
        let row = rows.get(dest.r + 1)
        if (!row) {
          row = doc.createElementNS(ns, 'row')
          row.setAttribute('r', String(dest.r + 1))
          cells.get(addr)!.parentElement!.after(row)
          rows.set(dest.r + 1, row)
        }
        const c = doc.createElementNS(ns, 'c')
        c.setAttribute('r', next)
        row.insertBefore(
          c,
          Array.from(row.children).find(
            (x) =>
              x.localName === 'c' &&
              XLSX.utils.decode_cell(x.getAttribute('r')!).c > XLSX.utils.decode_cell(next).c,
          ) ?? null,
        )
        cells.set(next, c)
      }
    }
    const dimension = nodes(doc, 'dimension')[0]
    if (dimension && ws['!ref']) {
      const range = XLSX.utils.decode_range(ws['!ref'])
      for (const addr of edits.keys()) {
        const { r, c } = XLSX.utils.decode_cell(addr)
        range.e.r = Math.max(range.e.r, r)
        range.e.c = Math.max(range.e.c, c)
      }
      dimension.setAttribute('ref', XLSX.utils.encode_range(range))
    }
    writes.push((v) => {
      for (const [addr, value] of edits) {
        const cell = cells.get(addr)!,
          inline = doc.createElementNS(ns, 'is'),
          t = doc.createElementNS(ns, 't')
        t.textContent = value(v)
        inline.append(t)
        cell.setAttribute('t', 'inlineStr')
        cell.replaceChildren(inline)
      }
      zip.file(path, serialize(doc))
    })
  }
  return {
    name,
    fields: [...fields],
    async exportFile(v) {
      writes.forEach((write) => write(v))
      return pack(zip)
    },
  }
}
export async function parseForm(file: File) {
  if (/\.txt$/i.test(file.name)) return custom(await file.text(), file.name.slice(0, -4) + '.docx')
  const bytes = await file.arrayBuffer(),
    zip = await JSZip.loadAsync(bytes)
  return /\.xlsx$/i.test(file.name) ? excel(zip, bytes, file.name) : docx(zip, file.name)
}
