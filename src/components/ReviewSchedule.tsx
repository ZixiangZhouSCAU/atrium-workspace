import { FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, getConnection } from '../api'
import { useI18n } from '../i18n'

type Settings = { daily:boolean; weekly:boolean; monthly:boolean; model:boolean; target:string; zone:string; time:string }

export default function ReviewSchedule() {
  const {lang,t} = useI18n()
  const [settings,setSettings] = useState<Settings>()
  const [notice,setNotice] = useState('')
  const [saving,setSaving] = useState(false)
  const path = 'assistant/reviews'
  useEffect(() => {
    let alive = true
    api<Settings>(path).then(data => {if(alive) setSettings(data)})
      .catch(error => {if(alive) setNotice(String(error))})
    return () => {alive=false}
  }, [])
  async function save() {
    setSaving(true)
    try {
      setSettings(await api<Settings>(path,'PUT',{...settings, lang}))
      setNotice(t('Schedule saved','已保存复盘计划'))
    } catch(error) {setNotice(String(error))}
    finally {setSaving(false)}
  }
  const labels = { daily:t('Daily','每日'),weekly:t('Sundays','每周日'),monthly:t('Month end','每月末') }
  return <section className="my-4 grid gap-3 rounded-2xl border border-default-200 p-4 text-sm">
    <strong className="flex items-center gap-2"><CalendarClock size={17}/>{t('Scheduled reviews','定期复盘')}</strong>
    {settings && <>
      <p>{getConnection().mode === 'cloud'
        ? t('When the dashboard loads, the latest due reviews are saved in Journal → Review drafts.', '加载首页时补生成最近一期到期复盘，存入小记 → 复盘草稿。')
        : t('Checks every minute while the local server runs. Latest due reviews appear in Journal → Review drafts.', '本地服务运行时每分钟检查，启动时补最近一期。结果存入小记 → 复盘草稿。')}</p>
      <div className="flex flex-wrap gap-2">
        {(['daily','weekly','monthly'] as const).map(key =>
          <Button key={key} type="button" size="sm" variant={settings[key]?'primary':'secondary'}
            isDisabled={saving} aria-pressed={settings[key]}
            onPress={()=>{setSettings({...settings,[key]:!settings[key]});setNotice('')}}>
            {settings[key]?'✓ ':''}{labels[key]}
          </Button>)}
      </div>
      <label className="flex flex-wrap items-center gap-2">{t('Server time','服务端时间')} · {settings.zone}
        <FieldInput type="time" disabled={saving} style={{width:'auto'}} value={settings.time} onChange={e=>{setSettings({...settings,time:e.target.value});setNotice('')}}/>
      </label>
      <label className="flex items-start gap-2">
        <FieldInput type="checkbox" style={{width:16,height:16,flexShrink:0}} disabled={!settings.target||saving} checked={settings.model}
          onChange={e=>{setSettings({...settings,model:e.target.checked});setNotice('')}}/>
        <span className="break-all">{t('Allow recurring AI suggestions','授权定期生成 AI 建议')} · {settings.target || t('Save a model first and reopen settings','请先保存模型并重新打开设置')}</span>
      </label>
      <p className="text-xs text-muted">{t('Only the date and counts of tasks, papers and projects go to the model. Without authorization or if unavailable, drafts use workspace statistics.', '仅向模型发送日期和任务、论文、项目统计数。未授权或模型不可用时只生成工作台统计草稿。')}</p>
      <Button type="button" variant="secondary" isDisabled={!settings.time || saving} onPress={save}>{t('Save review schedule','保存复盘计划')}</Button>
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
