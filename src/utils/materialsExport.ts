import * as XLSX from 'xlsx'
import type { Data } from '../api'
function today() {
  const d = new Date()
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function materialsWorkbook(profile: Data, items: Data[], groups: Data[]) {
  const book = XLSX.utils.book_new(),
    used = new Set<string>(['history'])
  function append(name: string, rows: (string | number)[][], widths: number[]) {
    const base =
      name
        .replace(/[:\\/?*\[\]\x00-\x1f]/g, '')
        .trim()
        .replace(/^'+|'+$/g, '') || '未分组'
    let title = '',
      i = 0
    do {
      const suffix = i ? ' (' + i + ')' : ''
      title = base.slice(0, 31 - suffix.length).replace(/[\ud800-\udbff']+$/, '') + suffix
      i++
    } while (used.has(title.toLowerCase()))
    used.add(title.toLowerCase())
    const ws = XLSX.utils.aoa_to_sheet(rows)
    ws['!cols'] = widths.map((wch) => ({ wch }))
    XLSX.utils.book_append_sheet(book, ws, title)
  }
  const day = Date.parse(today())
  const data = items
    .map((item) => {
      const id = item.type === 'id_card',
        type = id ? '证件' : '证书'
      const group = id ? '证件卡包' : groups.find((g) => g.id === item.groupId)?.name || '未分组'
      const days = (Date.parse(item.expiryDate) - day) / 86400000
      return { item, type, group: String(group), status: days < 0 ? '已过期' : days <= 30 ? '即将到期' : '有效' }
    })
    .sort((a, b) => a.type.localeCompare(b.type, 'zh') || a.group.localeCompare(b.group, 'zh'))
  const buckets = new Map<string, typeof data>()
  for (const r of data) {
    const key = JSON.stringify([r.type, r.group])
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(r)
  }
  const stats = (label: string, list: typeof data) => [
    label,
    list.length,
    ...['有效', '即将到期', '已过期'].map((s) => list.filter((r) => r.status === s).length),
    list.filter((r) => r.item.filePath).length,
  ]
  append(
    '材料总览',
    [
      ['个人档案', today()],
      ['姓名', profile.name, '学校', profile.university, '专业', profile.major],
      ['学号', profile.studentId, '电话', profile.phone, '邮箱', profile.email],
      [],
      ['材料分类', '条目数量', '有效数量', '即将到期', '已过期', '含附件数量'],
      ...[...buckets.values()].map((list) => stats(list[0].type + ' / ' + list[0].group, list)),
      stats('合计', data),
    ],
    [28, 20, 16, 28, 15, 34],
  )
  function details(title: string, list: typeof data) {
    append(
      title,
      [
        [
          '序号',
          '材料大类',
          '细分分组',
          '材料名称',
          '等级/级别',
          '证件/证书编号',
          '颁发机构',
          '获证日期',
          '有效期至',
          '状态',
          '备注',
          '附件路径',
        ],
        ...list.map(({ type, group, item: c, status }, i) => [
          i + 1,
          type,
          group,
          c.name,
          c.level,
          c.number == null ? '' : String(c.number),
          c.issuer,
          c.issueDate,
          c.expiryDate,
          status,
          c.notes,
          c.filePath,
        ]),
      ],
      [8, 13, 20, 40, 20, 28, 30, 16, 16, 14, 36, 58],
    )
  }
  details('全部材料（按类型）', data)
  for (const list of buckets.values()) details(list[0].group, list)
  return book
}
export function exportMaterials(profile: Data, items: Data[], groups: Data[]) {
  XLSX.writeFile(materialsWorkbook(profile, items, groups), '个人材料清单_' + today() + '.xlsx')
}
