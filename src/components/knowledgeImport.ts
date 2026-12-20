import type { Data } from '../api'

export type Entry = {
  table: 'journal_entries' | 'papers'
  data: Data
  source: string
}

function clean(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function noteText(html: string) {
  // Extract text without creating a DOM that could load external resources.
  return html.replace(/<br\s*\/?>|<\/(p|li|div|h[1-6])>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
    .replace(/&#39;/g,"'").replace(/&amp;/g,'&').trim()
}

export function markdownEntry(path: string, text: string, modified: number): Entry {
  const title = path.split('/').pop()!.replace(/\.md$/i, '')
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || ''
  const yamlTags = front.match(/^tags?:[ \t]*(.*(?:\r?\n[ \t]*-[ \t]+.*)*)/m)?.[1] || ''
  const tags = new Set(yamlTags.replace(/[\[\]"']/g, '').split(/,|\r?\n\s*-\s*/).map(t => t.trim().replace(/^#/,'')).filter(Boolean))
  for (const m of text.matchAll(/(?:^|\s)#([\p{L}_][\p{L}\p{N}_/-]*)/gu)) tags.add(m[1])
  const date = /^\d{4}-\d\d-\d\d/.exec(title)?.[0]
  const source = 'Obsidian · ' + path
  return { table: 'journal_entries', source, data: {
    title, folder: ['Obsidian', ...path.split('/').slice(0,-1)].join('/'),
    tags: [...tags], content: text + '\n\n' + source,
    date: date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)
      ? date : new Date(modified).toLocaleDateString('sv-SE'),
  } }
}

function zoteroRdf(text: string) {
  if (/<!DOCTYPE/i.test(text)) throw Error('DOCTYPE')
  const doc = new DOMParser().parseFromString(text,'application/xml')
  if (doc.querySelector('parsererror')) throw Error('RDF')
  const all = (node: Element, name: string) => Array.from(node.getElementsByTagNameNS('*',name))
  const field = (node: Element, name: string) => clean(all(node,name)[0]?.textContent)
  const attr = (node: Element, key: string) => node.getAttributeNS('http://www.w3.org/1999/02/22-rdf-syntax-ns#',key) || ''
  const records = Array.from(doc.documentElement.children)
  const lookup = new Map(records.map(n => [attr(n,'about') || attr(n,'nodeID'),n]))
  return records.filter(n => field(n,'itemType') && !['attachment','note','annotation'].includes(field(n,'itemType'))).map(n => ({
    title: field(n,'title'), itemType: field(n,'itemType'), date: field(n,'date'),
    DOI: all(n,'identifier').map(id => clean(id.textContent)).find(id => /^doi:/i.test(id))?.slice(4),
    abstractNote: field(n,'abstract'), publicationTitle: all(n,'isPartOf').map(v => field(v,'title')).find(Boolean),
    creators: all(n,'Person').map(a => ({ firstName: field(a,'givenName') || field(a,'givenname'), lastName: field(a,'surname') })),
    tags: all(n,'subject').map(t => clean(t.textContent)),
    notes: all(n,'isReferencedBy').map(ref => field(lookup.get(attr(ref,'resource') || attr(ref,'nodeID')) || ref, 'value')),
  }))
}

export function zoteroEntries(file: string, text: string): Entry[] {
  const raw = file.toLowerCase().endsWith('.rdf') ? zoteroRdf(text) : JSON.parse(text)
  const records: Data[] = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [raw]
  const items = records.map(record => record?.data || record).filter(Boolean)
  const children = new Map<string,string[]>()
  for (const r of items) {
    if (r.itemType !== 'note' || !r.parentItem) continue
    const notes = children.get(r.parentItem) || []
    notes.push(clean(r.note))
    children.set(r.parentItem, notes)
  }
  return items.filter(r => clean(r.title) && !['attachment','note','annotation'].includes(r.itemType)).map(r => {
    const author = r.author || r.creators
    const authors = Array.isArray(author) ? author.map(a => clean(a?.literal || a?.name) ||
      [clean(a?.given || a?.firstName), clean(a?.family || a?.lastName)].filter(Boolean).join(' ')).filter(Boolean).join(', ') : clean(author)
    const year = clean(r.issued?.['date-parts']?.[0]?.[0] || r.date || r.year).match(/\d{4}/)?.[0]
    const doi = clean(r.DOI || r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase()
    const source = 'Zotero · ' + [file, clean(r.key || r.itemKey || r.id || r.uri || doi)].filter(Boolean).join(' · ')
    const tags = Array.isArray(r.tags) ? r.tags.map((v: Data | string) => clean(typeof v === 'string' ? v : v?.tag)).filter(Boolean) : clean(r.keyword).split(/[,;]/).map(v => v.trim()).filter(Boolean)
    const notes = [r.abstract || r.abstractNote, r.note, ...(Array.isArray(r.notes) ? r.notes : []), ...(children.get(r.key) || [])]
      .map(n => noteText(clean(n?.note || n))).filter(Boolean)
    return { table: 'papers', source, data: {
      title: clean(r.title), authors, year: year ? Number(year) : null, doi,
      venue: clean(r['container-title'] || r.publicationTitle || r.publisher), itemType: clean(r.itemType || r.type) || 'journalArticle',
      tags, status:'pending', thesisNote: [...new Set(notes),clean(r.URL || r.url),source].filter(Boolean).join('\n\n'),
    }}
  })
}

export function classifyImports(entries: Entry[], existing: Data[]) {
  const keys = new Set<string>()
  const normalize = (v: unknown) => clean(v).toLowerCase().replace(/\s+/g,' ')
  function identities(item: Data) {
    if ('content' in item) return ['md:' + normalize(item.folder) + '/' + normalize(item.title)]
    const ids = ['title:' + normalize(item.title)]
    if (item.doi) ids.push('doi:' + normalize(item.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//,''))
    return ids
  }
  for (const item of existing) for (const key of identities(item)) keys.add(key)
  return entries.map(entry => {
    const ids = identities(entry.data)
    const duplicate = ids.some(key => keys.has(key))
    if (!duplicate) ids.forEach(key => keys.add(key))
    return { ...entry, duplicate }
  })
}
