import { Action, FieldInput } from '../../design-system/actions'
import { useState } from 'react'
import { ArrowLeft, Calculator, Scale } from 'lucide-react'
import type { Data } from '../../api'
import { useI18n } from '../../i18n'
import { EmptyState } from '../../design-system'
import './Decisions.css'

type Props = {
  offers: Data[]
  criteria: Data[]
  selected: number
  busy: boolean
  onWeight: (criterion: Data, weight: number) => void
  onScore: (job: Data, name: string, score: number) => void
  onBack: () => void
}

const colors = ['#2563eb', '#0f766e', '#a16207']
const role = (job: Data) => [job.company, job.position].filter(Boolean).join(' · ')

function Rating({
  value,
  label,
  max,
  busy,
  save,
}: {
  value?: number
  label: string
  max: number
  busy: boolean
  save: (n: number) => void
}) {
  return (
    <FieldInput
      type="number"
      inputMode="decimal"
      aria-label={label}
      placeholder="—"
      min={0}
      max={max}
      step="any"
      disabled={busy}
      defaultValue={value ?? ''}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.value = String(value ?? '')
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
      onBlur={(e) => {
        const field = e.currentTarget
        const next = field.valueAsNumber
        field.value = String(value ?? '')
        if (Number.isFinite(next) && next >= 0 && next <= max && next !== value) save(next)
      }}
    />
  )
}

function Radar({ criteria, jobs }: { criteria: Data[]; jobs: Data[] }) {
  const { t } = useI18n()
  const point = (i: number, radius: number) => {
    const angle = (i * Math.PI * 2) / criteria.length
    return [160 + Math.sin(angle) * radius, 126 - Math.cos(angle) * radius]
  }
  const ring = (r: number) => criteria.map((_, i) => point(i, r).join(',')).join(' ')
  return (
    <svg
      className="decision-chart"
      role="img"
      aria-label={t('Offer score radar', '岗位评分雷达图')}
      viewBox="0 0 320 252"
    >
      {[90, 72, 54, 36, 18].map((r) => (
        <polygon key={r} points={ring(r)} stroke="#dce4ef" fill={r === 90 ? '#f7faff' : 'none'} />
      ))}
      {criteria.map((c, i) => {
        const [x, y] = point(i, 90)
        const [tx, ty] = point(i, 110)
        return (
          <g key={c.name}>
            <line x1={160} y1={126} x2={x} y2={y} stroke="#dce4ef" />
            <text x={tx} y={ty} fill="#475569" textAnchor="middle" dominantBaseline="middle" fontSize="12">
              {c.label.length > 7 ? c.label.slice(0, 6) + '…' : c.label}
            </text>
          </g>
        )
      })}
      {jobs.map((job, j) => {
        if (criteria.some((c) => job.scores?.[c.name] == null)) return null
        const pts = criteria.map((c, i) => point(i, 9 * job.scores[c.name]))
        return (
          <g key={job.id} stroke={colors[j]}>
            <polygon
              points={pts.map((p) => p.join(',')).join(' ')}
              fill={colors[j]}
              fillOpacity=".08"
              strokeWidth="2"
              strokeDasharray={['', '6 3', '2 3'][j]}
            />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={3} fill="white" strokeWidth="2" />
            ))}
          </g>
        )
      })}
    </svg>
  )
}

function CalculatorPanel() {
  const { t } = useI18n()
  const [values, setValues] = useState(['', '12', '', ''])
  const [gross, months, deductions, rent] = values.map(Number)
  const filled = (i: number, max = 1e9) => values[i] !== '' && +values[i] >= 0 && +values[i] <= max
  const salary = filled(0) && gross > 0
  const net = salary && filled(2, gross)
  const outputs = [
    salary && filled(1, 24) && months >= 1 ? gross * months : null,
    net ? gross - deductions : null,
    net && filled(3) ? gross - deductions - rent : null,
  ]
  return (
    <details className="decision-calc">
      <summary>
        <Calculator size={18} />
        {t('Pay and rent calculator', '薪资与房租试算')}
      </summary>
      <p>
        {t(
          'Use RMB. Annual gross assumes equal payments. Enter monthly tax and contributions yourself. This estimate is temporary.',
          '单位为元，按每次等额发薪计算税前年薪。请自行填写每月个税和五险一金等扣款合计。试算结果不保存。',
        )}
      </p>
      <div className="decision-inputs">
        {[
          t('Monthly gross', '税前月薪'),
          t('Pay months', '发薪月数'),
          t('Monthly deductions', '每月扣款'),
          t('Monthly rent', '每月房租'),
        ].map((label, i) => (
          <label key={i}>
            {label}
            <FieldInput
              type="number"
              inputMode="decimal"
              min={i === 1 ? 1 : 0}
              max={i === 1 ? 24 : i === 2 && salary ? gross : 1e9}
              step="any"
              value={values[i]}
              placeholder="—"
              onChange={(e) => setValues(values.with(i, e.target.value))}
            />
          </label>
        ))}
      </div>
      <dl>
        {[t('Annual gross', '税前年薪'), t('Monthly net', '每月到手'), t('After rent', '扣租后结余')].map((name, i) => (
          <div key={i}>
            <dt>{name}</dt>
            <dd>
              {outputs[i] == null ? '—' : '¥' + outputs[i].toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

export default function Decisions({
  offers,
  criteria: savedCriteria,
  selected,
  busy,
  onWeight,
  onScore,
  onBack,
}: Props) {
  const { t } = useI18n()
  // Bootstrap the same dimensions as the demo on empty accounts. A saved custom set stays authoritative.
  const defaults: Data[] = ['总包', '生活成本', '成长', '工作平衡', '同城好友'].map((name, i) => ({
    name,
    weight: [30, 20, 25, 15, 10][i],
  }))
  const translations: Record<string, string> = {
    总包: 'Pay',
    生活成本: 'Costs',
    成长: 'Growth',
    工作平衡: 'Balance',
    同城好友: 'Friends',
  }
  const criteria = (
    savedCriteria.every((c) => defaults.some((d) => d.name === c.name))
      ? defaults.map((d) => savedCriteria.find((c) => c.name === d.name) ?? d)
      : savedCriteria
  ).map((c) => ({ ...c, label: t(translations[c.name] ?? c.name, c.name) }) as Data)
  const [choice, setChoice] = useState<{ forId: number; ids: number[] }>()
  const sorted = [...offers].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
  const picked = choice?.forId === selected ? sorted.filter((job) => choice.ids.includes(job.id)) : []
  const jobs = picked.length ? picked : sorted.slice(0, 2)
  const total = criteria.reduce((n, c) => n + Number(c.weight), 0)
  const score = (job: Data) => {
    if (!total || criteria.some((c) => c.weight > 0 && job.scores?.[c.name] == null)) return '—'
    return (criteria.reduce((n, c) => n + Number(job.scores?.[c.name] ?? 0) * c.weight, 0) / total).toFixed(2)
  }
  const back = (
    <Action className="decision-back" onClick={onBack}>
      <ArrowLeft size={16} />
      {t('Applications', '返回投递')}
    </Action>
  )
  return (
    <div className="career-decisions">
      {!offers.length ? (
        <EmptyState
          icon={Scale}
          title={t('No offers yet', '暂无录用通知')}
          description={t('Move an application to Offer to compare it here.', '将岗位阶段改为已录用，即可在这里对比。')}
          action={back}
        />
      ) : (
        <div className="decision-body">
          <div className="decision-head">
            <h2>{t('Compare offers', '录用对比')}</h2>
            {back}
          </div>
          {offers.length > 1 && (
            <fieldset>
              <legend>{t('Choose up to three roles', '选择要比较的岗位，最多三个')}</legend>
              {sorted.map((job) => {
                const checked = jobs.some((j) => j.id === job.id)
                return (
                  <label key={job.id}>
                    <FieldInput
                      type="checkbox"
                      checked={checked}
                      disabled={checked ? jobs.length === 1 : jobs.length >= 3}
                      onChange={() =>
                        setChoice({
                          forId: selected,
                          ids: checked
                            ? jobs.filter((j) => j.id !== job.id).map((j) => j.id)
                            : [...jobs.map((j) => j.id), job.id],
                        })
                      }
                    />
                    {role(job)}
                  </label>
                )
              })}
            </fieldset>
          )}
          <div className="decision-layout">
            <div>
              {jobs.map((job, i) => (
                <div key={job.id} className="decision-result">
                  <b style={{ color: colors[i] }}>{'ABC'[i]}</b>
                  <div>
                    <strong>{role(job)}</strong>
                    {job.salary && <p>{job.salary}</p>}
                  </div>
                  <strong style={{ color: colors[i] }} aria-label={t('Weighted score ', '加权分 ') + job.company}>
                    {score(job)}
                  </strong>
                </div>
              ))}
              {criteria.length >= 3 && <Radar criteria={criteria} jobs={jobs} />}
            </div>
            <div>
              <h3>{t('Score each role out of 10', '岗位评分 · 满分 10 分')}</h3>
              <p>
                {t(
                  'Weights are shared and normalized. Complete all scores for the radar. Changes save on blur.',
                  '各岗位共用权重，按权重占比计算加权分。填完全部评分后显示雷达图，移出输入框即保存。',
                )}
              </p>
              {!total && (
                <p role="status">{t('Set a positive weight to calculate scores.', '请至少设置一项大于零的权重。')}</p>
              )}
              <table>
                <thead>
                  <tr>
                    <th>{t('Factor', '维度')}</th>
                    <th>{t('Weight', '权重')}</th>
                    {jobs.map((job, i) => (
                      <th key={job.id} style={{ color: colors[i] }}>
                        {'ABC'[i]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((c) => (
                    <tr key={c.name}>
                      <th scope="row">{c.label}</th>
                      <td>
                        <Rating
                          key={c.weight}
                          value={c.weight}
                          max={100}
                          busy={busy}
                          label={c.label + t(' weight', '权重')}
                          save={(v) => onWeight(c, v)}
                        />
                      </td>
                      {jobs.map((job) => (
                        <td key={job.id}>
                          <Rating
                            key={job.scores?.[c.name] ?? 'blank'}
                            value={job.scores?.[c.name]}
                            max={10}
                            busy={busy}
                            label={role(job) + ' ' + c.label}
                            save={(v) => onScore(job, c.name, v)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <CalculatorPanel />
    </div>
  )
}
