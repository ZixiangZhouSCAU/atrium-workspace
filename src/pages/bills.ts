import type { Data } from '../api'
const rules: Record<string, RegExp> = {
  房租: /房租|租金/,
  交通: /出行|交通|地铁|公交|打车|滴滴|车票|铁路|骑行/,
  餐饮: /餐|饭|咖啡|奶茶|外卖|食品|早餐|美团|饿了么/,
  办公: /打印|文具|办公/,
  购物: /购物|百货|超市|淘宝|京东/,
  医疗: /医院|药房/,
}
export async function readBills(file: File, existing: Data[]) {
  const X = await import('xlsx')
  const bytes = await file.arrayBuffer()
  let book
  if (/\.csv$/i.test(file.name)) {
    let csv = new TextDecoder().decode(bytes)
    if (csv.includes('\uFFFD')) csv = new TextDecoder('gb18030').decode(bytes)
    book = X.read(csv, { type: 'string', raw: true, FS: ',' })
  } else book = X.read(bytes, { type: 'array', cellDates: true })
  const rows = X.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], {
    header: 1,
    defval: '',
  })
  const at = rows.findIndex(
    (row) =>
      row.some((x) => /交易时间|交易创建时间|付款时间|交易日期|^时间$/.test(String(x).trim())) &&
      row.some((x) => String(x).includes('金额')),
  )
  if (at < 0) throw Error('未找到微信、支付宝账单表头')
  const head = rows[at].map((x) => String(x).replace(/\s/g, ''))
  const defaultAccount =
    /支付宝/.test(file.name + rows.slice(0, at).join()) || head.includes('交易分类') || head.includes('交易号')
      ? '支付宝'
      : '微信'
  const key = (r: Data) => [r.date, r.amount, r.type, r.account, r.notes].join('|')
  const known = new Map<string, number>()
  for (const r of existing) known.set(key(r), (known.get(key(r)) || 0) + 1)
  const bills: Data[] = []
  let duplicates = 0,
    skipped = 0
  for (const row of rows.slice(at + 1)) {
    const get = (re: RegExp) => String(row[head.findIndex((h) => re.test(h))] ?? '').trim()
    const dir = get(/^收[\/支]|^收入\/支出|^类型$/),
      status = get(/交易状态|当前状态/)
    const stamp = row[head.findIndex((h) => /交易时间|交易创建时间|付款时间|交易日期|^时间$/.test(h))]
    const raw = stamp instanceof Date ? stamp.toLocaleString('sv-SE') : String(stamp ?? '').trim()
    const d = raw.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/)
    const date = d ? [d[1], d[2].padStart(2, '0'), d[3].padStart(2, '0')].join('-') : ''
    const amount = Number(get(/^金额|^交易金额/).replace(/[¥￥,\s]/g, ''))
    if (
      !/^(收入|支出)$/.test(dir) ||
      /关闭|失败|撤销|等待|未支付|已全额退款|^已退款$/.test(status) ||
      !date ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      !(amount > 0 && Number.isFinite(amount))
    ) {
      skipped++
      continue
    }
    const type = dir === '收入' ? 'income' : 'expense'
    const account = defaultAccount
    const notes = [get(/交易对方/), get(/^商品/), get(/^备注/), get(/^账单标记/), raw.split(/\s/)[1]]
      .filter(Boolean)
      .join(' · ')
    const label = get(/交易分类|交易类型|^分类$/),
      text = label + notes + status
    const category = type === 'income'
        ? /工资|实习/.test(text)
          ? '实习'
          : /生活费/.test(text)
            ? '生活费'
            : /退款/.test(text)
              ? '退款'
              : '其他收入'
        : Object.entries(rules).find(([, re]) => re.test(text))?.[0] || '其他'
    const bill = { type, date, amount, account, category, notes }
    const k = key(bill),
      count = known.get(k) || 0
    if (count) {
      known.set(k, count - 1)
      duplicates++
    } else bills.push(bill)
  }
  return { bills, duplicates, skipped }
}
