import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
export async function pdfLibrary() {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = worker
  return pdf
}
export async function extractPdfMetadata(file: File) {
  const pdf = await pdfLibrary()
  const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
  try {
    const doc = await task.promise
    const info = (await doc.getMetadata().catch(() => null))?.info as Record<string, string> | undefined
    const pages: string[] = []
    const lines: { text: string; size: number; y: number }[] = []
    for (let n = 1; n <= Math.min(doc.numPages, 12); n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const words: string[] = []
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue
        words.push(item.str)
        if (n === 1) {
          const last = lines.at(-1),
            y = item.transform[5]
          if (last && Math.abs(last.y - y) < 3) last.text += ' ' + item.str
          else lines.push({ text: item.str, size: item.height, y })
        }
      }
      pages.push(words.join(' ').replace(/\s+/g, ' ').trim())
    }
    const name = file.name.replace(/\.pdf$/i, '')
    const first = pages[0] || ''
    const heading = lines
      .slice(0, 12)
      .filter((l) => l.text.length > 5 && !/arxiv|doi:|abstract/i.test(l.text))
      .sort((a, b) => b.size - a.size || b.text.length - a.text.length)[0]
    const idx = lines.indexOf(heading)
    const continuation = heading && lines[idx + 1]?.size === heading.size && heading.size > 13
    const meta = info?.Title?.trim()
    const title =
      meta && meta !== name && !/untitled|microsoft word|\.pdf$|\.docx?$|^[\d_.-]+$|^[a-f0-9]{20,}$/i.test(meta)
        ? meta
        : heading
          ? heading.text + (continuation ? ' ' + lines[idx + 1].text : '')
          : name
    const authorLine = lines[idx + (continuation ? 2 : 1)]?.text || ''
    const authors =
      info?.Author?.trim() ||
      (heading &&
      authorLine.length < 180 &&
      !/abstract|摘要|university|@|department|doi|introduction/i.test(authorLine)
        ? authorLine
        : '')
    const year =
      Number(((info?.CreationDate || '') + ' ' + first).match(/(?:19[89]\d|20[01]\d|202[0-7])/)?.[0]) ||
      new Date().getFullYear()
    const abstract =
      pages
        .slice(0, 2)
        .join(' ')
        .match(
          /(?:\babstract\b|摘要)\s*[:：—-]?\s*(.{20,3500}?)(?=\s*(?:keywords|index terms|(?:1|I)\.?\s*Introduction|关键词|引言)|$)/i,
        )?.[1] || ''
    const doi = first.match(/\b10\.\d{4,9}\/[^\s<>]+/i)?.[0].replace(/[.,;]+$/, '') || ''
    const arxiv = first.match(/arxiv\s*:?\s*(\d{4}\.\d{4,5}(?:v\d+)?)/i)?.[1] || ''
    return { title, authors, year, abstract, doi, arxiv, pages, totalPages: doc.numPages }
  } finally {
    await task.destroy()
  }
}
