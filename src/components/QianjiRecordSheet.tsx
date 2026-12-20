import { Picker } from '../design-system/fields'
import { Action, FieldInput } from '../design-system/actions'
import { useEffect, useMemo, useState } from 'react'
import {
  X,
  Delete,
  Sparkles,
  Calendar,
  Wallet,
  ArrowRight,
  Users,
  Check,
  Repeat,
  Trash2,
  Zap,
} from 'lucide-react'
import { api, failure, money, type Data } from '../api'
import {
  QIANJI_EXPENSE_CATEGORIES,
  QIANJI_INCOME_CATEGORIES,
} from './qianjiCategories'

function evalExpr(raw: string): number {
  const cleaned = raw.replace(/\s+/g, '')
  if (!cleaned) return 0
  // Safe simple +/- arithmetic evaluator (no eval/Function)
  const tokens = cleaned.match(/[+-]?(\d+\.?\d*|\.\d+)/g)
  if (!tokens) return 0
  let totalCents = 0
  for (const tok of tokens) {
    const n = Number(tok)
    if (Number.isFinite(n)) totalCents += Math.round(n * 100)
  }
  return Math.max(0, totalCents / 100)
}

function hasPendingOp(expr: string): boolean {
  return /[+-]\d/.test(expr.replace(/^[+-]/, ''))
}

function offsetDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

const QUICK_TEMPLATES = [
  { label: '早餐', category: '餐饮', amount: '12', notes: '早餐' },
  { label: '午餐', category: '餐饮', amount: '25', notes: '午餐' },
  { label: '晚餐', category: '餐饮', amount: '28', notes: '晚餐' },
  { label: '咖啡/奶茶', category: '餐饮', amount: '18', notes: '饮品' },
  { label: '地铁公交', category: '交通', amount: '5', notes: '通勤交通' },
  { label: '打车', category: '交通', amount: '22', notes: '打车' },
  { label: '超市日用', category: '日用', amount: '35', notes: '超市日用' },
]

const initialSettlement = (kind: string) =>
  kind === 'aa' ? 'pending' : kind === 'reimburse' ? 'to_submit' : 'settled'

export default function QianjiRecordSheet({
  initialMode = 'expense',
  initialDraft,
  editingTx,
  accounts,
  friends,
  onClose,
  onSaved,
}: {
  initialMode?: 'expense' | 'income' | 'transfer'
  initialDraft: Data
  editingTx?: Data | null
  accounts: Data[]
  friends: Data[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const liquid = useMemo(() => accounts.filter((a) => !a.physical), [accounts])
  const isEditing = Boolean(editingTx?.id)

  const [mode, setMode] = useState<'expense' | 'income' | 'transfer'>(
    editingTx ? (editingTx.type === 'income' ? 'income' : 'expense') : initialMode,
  )
  const [category, setCategory] = useState<string>(
    editingTx?.category || initialDraft.category || (initialMode === 'income' ? '实习' : '餐饮'),
  )
  const [expr, setExpr] = useState<string>(
    editingTx?.amount ? String(editingTx.amount) : initialDraft.amount ? String(initialDraft.amount) : '',
  )
  const [date, setDate] = useState<string>(
    editingTx?.date || initialDraft.date || offsetDate(0),
  )
  const [accountId, setAccountId] = useState<number>(
    Number(editingTx?.accountId || initialDraft.accountId || liquid[0]?.id || 0),
  )
  const [fromAccountId, setFromAccountId] = useState<number>(
    Number(initialDraft.fromAccountId || liquid[0]?.id || 0),
  )
  const [toAccountId, setToAccountId] = useState<number>(
    Number(initialDraft.toAccountId || liquid[1]?.id || liquid[0]?.id || 0),
  )
  const [notes, setNotes] = useState<string>(editingTx?.notes || initialDraft.notes || '')
  const [splitType, setSplitType] = useState<string>(editingTx?.splitType || initialDraft.splitType || 'none')
  const [friendId, setFriendId] = useState<string>(
    editingTx?.friendId ? String(editingTx.friendId) : initialDraft.friendId ? String(initialDraft.friendId) : '',
  )
  const [aiText, setAiText] = useState('')
  const [aiOpen, setAiOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const categories = mode === 'income' ? QIANJI_INCOME_CATEGORIES : QIANJI_EXPENSE_CATEGORIES
  const amount = evalExpr(expr)
  const needEquals = hasPendingOp(expr)
  const today = offsetDate(0)
  const yesterday = offsetDate(-1)

  const accentColor =
    mode === 'expense' ? '#E05252' : mode === 'income' ? '#16A34A' : '#2563EB'

  function pressKey(k: string) {
    if (k === 'DEL') {
      setExpr((prev) => prev.slice(0, -1))
      return
    }
    if (k === '=') {
      const val = evalExpr(expr)
      setExpr(val > 0 ? String(Number(val.toFixed(2))) : '')
      return
    }
    if (k === '+' || k === '-') {
      setExpr((prev) => {
        if (!prev) return ''
        if (/[+-]$/.test(prev)) return prev.slice(0, -1) + k
        return prev + k
      })
      return
    }
    if (k === '.') {
      setExpr((prev) => {
        const lastSegment = prev.split(/[+-]/).pop() || ''
        if (lastSegment.includes('.')) return prev
        return (prev || '0') + '.'
      })
      return
    }
    setExpr((prev) => {
      const lastSegment = prev.split(/[+-]/).pop() || ''
      const dotIdx = lastSegment.indexOf('.')
      if (dotIdx !== -1 && lastSegment.length - dotIdx > 2) return prev
      if (lastSegment === '0' && k !== '.') return prev.slice(0, -1) + k
      if (prev.length >= 18) return prev
      return prev + k
    })
  }

  // Physical keyboard support for fast desktop bookkeeping
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === '+' || e.key === '-') {
        e.preventDefault()
        pressKey(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        pressKey('DEL')
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (needEquals) pressKey('=')
        else void handleSave(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [expr, mode, category, date, accountId, fromAccountId, toAccountId, notes, splitType, friendId, needEquals, busy])

  async function handleAiParse() {
    if (!aiText.trim() || busy) return
    setBusy(true)
    try {
      const result = await api<Data>('ai/parse-expense', 'POST', {
        text: aiText.replace('昨晚', '昨天晚上'),
      })
      const matchedAcc = liquid.find(
        (a) =>
          result.account &&
          (a.name.includes(result.account) || result.account.includes(a.name.slice(0, 2))),
      )
      setMode(result.type === 'income' ? 'income' : 'expense')
      if (result.category) setCategory(result.category)
      if (result.amount) setExpr(String(result.amount))
      if (result.date) setDate(result.date)
      if (matchedAcc) setAccountId(matchedAcc.id)
      setNotes(aiText.trim())
      setAiText('')
      setAiOpen(false)
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  async function handleSave(keepOpen: boolean) {
    if (busy) return
    const finalAmount = evalExpr(expr)
    if (finalAmount <= 0) {
      setToast('请输入大于 0 的金额')
      setTimeout(() => setToast(''), 1800)
      return
    }
    setBusy(true)
    try {
      if (mode === 'transfer') {
        if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
          setToast('请选择两个不同的账户')
          setTimeout(() => setToast(''), 1800)
          return
        }
        await api('transfers', 'POST', {
          fromAccountId,
          toAccountId,
          amount: finalAmount,
          date,
          notes: notes.trim(),
        })
      } else {
        const accObj = accounts.find((a) => a.id === Number(accountId))
        const payload = {
          category: category.trim() || '其他',
          date,
          account: accObj?.name || '微信钱包',
          accountId: accObj?.id ?? null,
          notes: notes.trim(),
          splitType,
          type: mode,
          friendId: Number(friendId) || null,
          amount: finalAmount,
          settlementStatus: editingTx?.settlementStatus || initialSettlement(splitType),
        }
        if (isEditing && editingTx) {
          await api('transactions/' + editingTx.id, 'PATCH', payload)
        } else {
          await api('transactions', 'POST', payload)
        }
      }
      await onSaved()
      if (keepOpen && !isEditing) {
        setExpr('')
        setNotes('')
        setToast(`已记入 ¥${finalAmount.toFixed(2)}，继续下一笔`)
        setTimeout(() => setToast(''), 2000)
      } else {
        onClose()
      }
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="qj-backdrop" onClick={onClose}>
      <div className="qj-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="钱迹风格极速记账">
        {/* Top segmented tabs */}
        <div className="qj-head">
          <div className="qj-tabs">
            {(
              [
                ['expense', '支出'],
                ['income', '收入'],
                ...(!isEditing ? ([['transfer', '转账']] as const) : []),
              ] as const
            ).map(([k, label]) => (
              <Action
                key={k}
                type="button"
                className={mode === k ? 'active' : ''}
                style={mode === k ? ({ color: accentColor, '--qj-tab-accent': accentColor } as any) : undefined}
                onClick={() => {
                  setMode(k)
                  if (k === 'expense') setCategory('餐饮')
                  if (k === 'income') setCategory('实习')
                }}
              >
                {label}
              </Action>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {isEditing && editingTx && (
              <Action
                type="button"
                className="qj-icon-btn text-[#DC2626]"
                title="删除这笔账单"
                disabled={busy}
                onClick={async () => {
                  if (!confirm('确认删除这笔账单并恢复账户余额？')) return
                  setBusy(true)
                  try {
                    await api('transactions/' + editingTx.id, 'DELETE')
                    await onSaved()
                    onClose()
                  } catch (e) {
                    failure(e)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <Trash2 className="!w-4 !h-4" />
              </Action>
            )}
            {mode !== 'transfer' && (
              <Action
                type="button"
                className={`qj-icon-btn ${aiOpen ? 'active' : ''}`}
                title="AI 一句话速记"
                onClick={() => setAiOpen((v) => !v)}
              >
                <Sparkles className="!w-4 !h-4" />
              </Action>
            )}
            <Action type="button" className="qj-icon-btn" aria-label="关闭" onClick={onClose}>
              <X className="!w-4 h-4" />
            </Action>
          </div>
        </div>

        {/* Optional AI quick input */}
        {aiOpen && mode !== 'transfer' && (
          <div className="qj-ai-bar">
            <FieldInput
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAiParse()}
              placeholder="说一句话自动填单，例如：昨晚微信吃火锅 86 元"
              autoFocus
            />
            <Action type="button" className="primary text-xs px-3 py-1.5" disabled={busy || !aiText.trim()} onClick={handleAiParse}>
              识别
            </Action>
          </div>
        )}

        {/* Middle body: Category Grid OR Transfer Selector */}
        <div className="qj-body">
          {mode === 'expense' && !isEditing && (
            <div className="qj-templates" aria-label="快捷记账模板">
              <span className="qj-tpl-lead">
                <Zap className="!w-3 h-3" /> 速记
              </span>
              {QUICK_TEMPLATES.map((tpl) => (
                <Action
                  key={tpl.label}
                  type="button"
                  className="qj-tpl-chip"
                  onClick={() => {
                    setCategory(tpl.category)
                    setExpr(tpl.amount)
                    setNotes(tpl.notes)
                  }}
                >
                  {tpl.label} ¥{tpl.amount}
                </Action>
              ))}
            </div>
          )}
          {mode === 'transfer' ? (
            <div className="qj-transfer-box">
              <label className="qj-transfer-card">
                <small>转出账户</small>
                <Picker aria-label="转出账户" value={fromAccountId} onChange={(e) => setFromAccountId(Number(e.target.value))}>
                  {liquid.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({money(Number(a.balance))})
                    </option>
                  ))}
                </Picker>
              </label>
              <Action
                type="button"
                className="qj-swap-btn"
                title="互换转出与转入账户"
                onClick={() => {
                  setFromAccountId(toAccountId)
                  setToAccountId(fromAccountId)
                }}
              >
                <ArrowRight className="!w-4 !h-4" />
              </Action>
              <label className="qj-transfer-card">
                <small>转入账户</small>
                <Picker aria-label="转入账户" value={toAccountId} onChange={(e) => setToAccountId(Number(e.target.value))}>
                  {liquid.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({money(Number(a.balance))})
                    </option>
                  ))}
                </Picker>
              </label>
            </div>
          ) : (
            <div className="qj-cat-grid">
              {categories.map((cat) => {
                const Icon = cat.icon
                const active = category === cat.name
                return (
                  <Action
                    key={cat.name}
                    type="button"
                    className={`qj-cat-item ${active ? 'active' : ''}`}
                    onClick={() => setCategory(cat.name)}
                  >
                    <span
                      className="qj-cat-circle"
                      style={{
                        background: active ? cat.color : cat.bg,
                        color: active ? '#fff' : cat.color,
                      }}
                    >
                      <Icon className="!w-4.5 !h-4.5" />
                    </span>
                    <span className="qj-cat-name">{cat.name}</span>
                  </Action>
                )
              })}
            </div>
          )}
        </div>

        {/* Amount Display + Notes + Quick Chips */}
        <div className="qj-panel">
          {toast && <div className="qj-toast">{toast}</div>}

          <div className="qj-amount-row">
            <FieldInput
              type="text"
              className="qj-note-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="点击写备注…"
            />
            <div className="qj-amount-display" style={{ color: accentColor }}>
              {expr && needEquals && <small className="qj-expr">{expr}</small>}
              <strong className="tabular-nums">¥{amount.toFixed(2)}</strong>
            </div>
          </div>

          <div className="qj-chips">
            {mode !== 'transfer' && (
              <label className="qj-chip">
                <Wallet className="!w-3.5 !h-3.5" />
                <Picker aria-label="账户" value={accountId} onChange={(e) => setAccountId(Number(e.target.value))}>
                  {liquid.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Picker>
              </label>
            )}

            <div className="qj-chip">
              <Calendar className="!w-3.5 !h-3.5" />
              <Action
                type="button"
                className={date === today ? 'font-semibold text-[#2563EB]' : ''}
                onClick={() => setDate(today)}
              >
                今天
              </Action>
              <span className="opacity-30">|</span>
              <Action
                type="button"
                className={date === yesterday ? 'font-semibold text-[#2563EB]' : ''}
                onClick={() => setDate(yesterday)}
              >
                昨天
              </Action>
              <FieldInput
                type="date"
                aria-label="选择日期"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="qj-date-inline"
              />
            </div>

            {mode !== 'transfer' && (
              <label className="qj-chip">
                <Repeat className="!w-3.5 !h-3.5" />
                <Picker aria-label="分摊方式" value={splitType} onChange={(e) => setSplitType(e.target.value)}>
                  <option value="none">普通</option>
                  <option value="aa">AA 分摊</option>
                  <option value="reimburse">报销</option>
                </Picker>
              </label>
            )}

            {mode !== 'transfer' && splitType !== 'none' && (
              <label className="qj-chip">
                <Users className="!w-3.5 !h-3.5" />
                <Picker aria-label="好友" value={friendId} onChange={(e) => setFriendId(e.target.value)}>
                  <option value="">关联好友</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Picker>
              </label>
            )}
          </div>

          {/* Qianji Calculator Keypad */}
          <div className="qj-keypad">
            {['7', '8', '9'].map((k) => (
              <Action key={k} type="button" onClick={() => pressKey(k)}>
                {k}
              </Action>
            ))}
            <Action type="button" className="qj-key-op" aria-label="退格" onClick={() => pressKey('DEL')}>
              <Delete className="!w-4.5 !h-4.5" />
            </Action>

            {['4', '5', '6'].map((k) => (
              <Action key={k} type="button" onClick={() => pressKey(k)}>
                {k}
              </Action>
            ))}
            <Action type="button" className="qj-key-op" onClick={() => pressKey('+')}>
              +
            </Action>

            {['1', '2', '3'].map((k) => (
              <Action key={k} type="button" onClick={() => pressKey(k)}>
                {k}
              </Action>
            ))}
            <Action type="button" className="qj-key-op" onClick={() => pressKey('-')}>
              −
            </Action>

            {!isEditing ? (
              <Action
                type="button"
                className="qj-key-again"
                disabled={busy}
                onClick={() => (needEquals ? pressKey('=') : void handleSave(true))}
              >
                再记一笔
              </Action>
            ) : (
              <Action type="button" className="qj-key-op" onClick={() => setExpr('')}>
                清零
              </Action>
            )}
            <Action type="button" onClick={() => pressKey('0')}>
              0
            </Action>
            <Action type="button" onClick={() => pressKey('.')}>
              .
            </Action>
            <Action
              type="button"
              className="qj-key-done"
              style={{ background: accentColor }}
              disabled={busy}
              onClick={() => (needEquals ? pressKey('=') : void handleSave(false))}
            >
              {needEquals ? '=' : busy ? '…' : <span className="inline-flex items-center gap-1"><Check className="!w-4 !h-4" />完成</span>}
            </Action>
          </div>
        </div>
      </div>
    </div>
  )
}
