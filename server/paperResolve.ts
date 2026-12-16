const clean = (s = '') =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
export async function resolvePaper(value: unknown) {
  try {
    const input = String(value ?? '').trim()
    const arxiv =
      input.match(
        /^(?:(?:https?:\/\/)?(?:www\.)?arxiv\.org\/(?:abs|pdf)\/|arxiv:\s*)?(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?(?:[?#].*)?$/i,
      )?.[1] || ''
    const doi = arxiv ? '' : decodeURIComponent(input.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, ''))
    if (!arxiv && !/^10\.\d{4,9}\/\S+$/i.test(doi))
      return { ok: false, error: '请输入有效的 arXiv ID、论文链接或 DOI' }
    const r = await fetch(
      arxiv
        ? 'https://export.arxiv.org/api/query?id_list=' + arxiv
        : 'https://api.crossref.org/works/' + encodeURIComponent(doi),
      { signal: AbortSignal.timeout(8000) },
    )
    if (!r.ok) throw Error()
    let title = '',
      authors = '',
      year: number | null = null,
      venue = '',
      abstract = '',
      itemType = 'preprint'
    if (arxiv) {
      const entry = (await r.text()).match(/<entry\b[^>]*>([\s\S]*?)<\/entry>/)?.[1] || ''
      const field = (name: string) =>
        clean(entry.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>'))?.[1])
      title = field('title')
      authors = Array.from(entry.matchAll(/<name>(.*?)<\/name>/gs), (m) => clean(m[1])).join(', ')
      year = Number(field('published').slice(0, 4)) || null
      abstract = field('summary')
      venue = 'arXiv Preprint'
      if (title === 'Error') throw Error()
    } else {
      const m = (await r.json()).message
      title = clean(m.title?.[0])
      authors = (m.author || [])
        .map((a: Record<string, string>) => a.name || [a.given, a.family].filter(Boolean).join(' '))
        .join(', ')
      year = (m.published || m.issued || m['published-online'])?.['date-parts']?.[0]?.[0] || null
      venue = clean(m['container-title']?.[0])
      abstract = clean(m.abstract)
      itemType =
        m.type === 'proceedings-article'
          ? 'conferencePaper'
          : m.type === 'posted-content'
            ? 'preprint'
            : 'journalArticle'
    }
    if (!title) throw Error()
    return {
      ok: true,
      paper: {
        title,
        authors,
        year,
        venue,
        doi,
        arxiv,
        itemType,
        abstract,
        pages: abstract ? [abstract] : [],
        totalPages: 1,
      },
    }
  } catch {
    return { ok: false, error: '未能获取论文，请检查编号或网络，稍后重试或手动录入。' }
  }
}
