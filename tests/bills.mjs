import assert from 'node:assert/strict'
import X from 'xlsx'
import { readBills } from '../src/pages/bills.ts'

const csv = new File(
  [
    '微信支付账单明细\r\n交易时间,交易类型,交易对方,商品,收/支,金额(元),当前状态\r\n2026-12-01 10:00:00,商户消费,地铁,车票,支出,￥6.00,支付成功\r\n2026-12-02,转账,好友,/,中性交易,30,交易成功\r\n2026-12-04,消费,饭店,餐饮,支出,25,交易关闭',
  ],
  '微信.csv',
)
const result = await readBills(csv, [])
assert.equal(result.skipped, 2)
assert.equal(result.bills.length, 1)
assert.equal(result.bills[0].category, '交通')
assert.equal(result.bills[0].amount, 6)
assert.equal((await readBills(csv, result.bills)).duplicates, 1)
const book = X.utils.book_new()
X.utils.book_append_sheet(
  book,
  X.utils.aoa_to_sheet([
    ['支付宝交易明细'],
    ['交易时间', '交易分类', '交易对方', '商品说明', '收/支', '金额', '交易状态'],
    [new Date(2027, 4, 2, 11, 30), '餐饮美食', '食堂', '午餐', '支出', 12.34, '交易成功'],
    ['2027/5/3 09:00', '工资', '实习单位', '工资', '收入', '1,200.00', '交易成功'],
  ]),
  '账单',
)
const { bills } = await readBills(
  new File([X.write(book, { type: 'buffer', bookType: 'xlsx' })], '账单.xlsx'),
  [],
)
assert.deepEqual(
  bills.map((b) => [b.date, b.account, b.category, b.amount, b.type]),
  [
    ['2027-05-02', '支付宝', '餐饮', 12.34, 'expense'],
    ['2027-05-03', '支付宝', '实习', 1200, 'income'],
  ],
)
console.log('WeChat CSV, Alipay XLSX, duplicates and exclusions OK')
