import { Action, FieldInput } from '../design-system/actions'
import { Button, Chip } from '@heroui/react'
﻿import { useEffect, useMemo, useState } from 'react'
import { getMap, registerMap } from 'echarts/core'
import { Plus, ChevronDown, ChevronUp } from 'lucide-react'
import { api, failure, money, type Data } from '../api'
import { useI18n } from '../i18n'
import EChart from '../components/EChart'
import Modal from '../components/Modal'
import Satellite from './Satellite'
import cities from './cities'
import './workbench.css'
import './knowledge.css'
import { MapPinned, Orbit, Network, Map as MapIcon } from 'lucide-react'

const brandBlue = '#2563EB'

const PROVINCE_MAP: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区',
}

const PROVINCE_EN: Record<string, string> = {
  北京市: 'Beijing',
  天津市: 'Tianjin',
  上海市: 'Shanghai',
  重庆市: 'Chongqing',
  河北省: 'Hebei',
  山西省: 'Shanxi',
  辽宁省: 'Liaoning',
  吉林省: 'Jilin',
  黑龙江省: 'Heilongjiang',
  江苏省: 'Jiangsu',
  浙江省: 'Zhejiang',
  安徽省: 'Anhui',
  福建省: 'Fujian',
  江西省: 'Jiangxi',
  山东省: 'Shandong',
  河南省: 'Henan',
  湖北省: 'Hubei',
  湖南省: 'Hunan',
  广东省: 'Guangdong',
  海南省: 'Hainan',
  四川省: 'Sichuan',
  贵州省: 'Guizhou',
  云南省: 'Yunnan',
  陕西省: 'Shaanxi',
  甘肃省: 'Gansu',
  青海省: 'Qinghai',
  台湾省: 'Taiwan',
  内蒙古自治区: 'Inner Mongolia',
  广西壮族自治区: 'Guangxi',
  西藏自治区: 'Tibet',
  宁夏回族自治区: 'Ningxia',
  新疆维吾尔自治区: 'Xinjiang',
  香港特别行政区: 'Hong Kong',
  澳门特别行政区: 'Macau',
}

function toFullProvince(raw?: string) {
  if (!raw) return ''
  if (Object.values(PROVINCE_MAP).includes(raw)) return raw
  const cleaned = raw.replace(/(省|市|自治区|壮族自治区|回族自治区|维吾尔自治区|特别行政区)$/, '')
  return PROVINCE_MAP[cleaned] || raw
}

function dateKey(d = new Date()) {
  return d.toLocaleDateString('sv-SE')
}

function activity(f: Data, log?: Data) {
  const today = dateKey(),
    birth = f.birthday?.slice(5)
  for (let i = 0; birth && i <= 7; i++) {
    const d = new Date()
    d.setDate(d.getDate() + i)
    if (dateKey(d).endsWith(birth)) return `Birthday on ${d.getMonth() + 1}/${d.getDate()}`
  }
  const days = (Date.parse(today) - Date.parse(f.lastContact)) / 86400000
  if (days > 60) return `${Math.floor(days)}d since last contact`
  return log
    ? `${Number(log.date.slice(5, 7))}/${Number(log.date.slice(-2))} · ${log.content}`
    : f.lastContact
      ? `Last contact ${f.lastContact}`
      : f.notes || 'No recent activity'
}

function network(list: Data[]) {
  const hubs = new Map<string, Data>(),
    links: Data[] = []
  const people = list.map((f) => {
    const id = 'friend' + f.id
    for (const [kind, names] of [
      ['City', [f.city]],
      ['Circle', f.tags || []],
    ] as const) {
      for (const name of names) {
        const target = kind + ':' + name
        hubs.set(target, {
          id: target,
          name,
          symbolSize: kind === 'City' ? 46 : 56,
          itemStyle: { color: kind === 'City' ? brandBlue : '#64748B' },
          label: { color: 'white', position: 'inside' },
        })
        links.push({ source: id, target })
      }
    }
    return {
      id,
      name: f.name,
      friendId: f.id,
      symbolSize: 14,
      itemStyle: { color: '#EFF6FF', borderColor: brandBlue },
    }
  })
  return {
    series: [
      {
        type: 'graph',
        layout: 'force',
        force: { repulsion: 260, edgeLength: 90, gravity: 0.1 },
        roam: true,
        draggable: true,
        label: { show: true, position: 'bottom', color: '#111827' },
        lineStyle: { color: '#CBD5E1' },
        emphasis: { focus: 'adjacency' },
        data: [...people, ...hubs.values()],
        links,
      },
    ],
  }
}

function choroplethAtlas(allFriends: Data[], activeProvince: string) {
  const counts = new Map<string, number>()
  for (const full of Object.values(PROVINCE_MAP)) counts.set(full, 0)
  for (const f of allFriends) {
    const full = toFullProvince(f.province || f.city)
    if (full) counts.set(full, (counts.get(full) || 0) + 1)
  }
  const maxVal = Math.max(1, ...counts.values())
  const mapData = Array.from(counts, ([name, value]) => ({
    name,
    value,
    itemStyle:
      name === activeProvince && value > 0
        ? { borderColor: '#1E3A8A', borderWidth: 2 }
        : undefined,
  }))

  return {
    animation: true,
    animationDurationUpdate: 240,
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#E2E8F0',
      borderWidth: 1,
      textStyle: { color: '#111827', fontSize: 13 },
      formatter: (p: Data) => {
        const val = Number(p.value || 0)
        const en = PROVINCE_EN[p.name] || p.name
        return `<strong>${en}</strong><br/>Contacts: ${val}`
      },
    },
    visualMap: {
      type: 'continuous',
      min: 0,
      max: maxVal,
      left: 16,
      bottom: 44,
      itemWidth: 12,
      itemHeight: 88,
      text: ['High', 'Low'],
      textStyle: { color: '#64748B', fontSize: 12 },
      inRange: {
        color: ['#F1F5F9', '#DBEAFE', '#93C5FD', '#3B82F6', '#1D4ED8'],
      },
      calculable: false,
    },
    series: [
      {
        name: 'Contact Density',
        type: 'map',
        map: 'china',
        roam: true,
        aspectScale: 0.75,
        layoutCenter: ['52%', '52%'],
        layoutSize: '104%',
        scaleLimit: { min: 0.8, max: 12 },
        selectedMode: false,
        label: { show: false },
        emphasis: {
          label: { show: false },
          itemStyle: {
            areaColor: '#1E40AF',
            borderColor: '#FFFFFF',
            borderWidth: 1.4,
          },
        },
        itemStyle: {
          borderColor: '#FFFFFF',
          borderWidth: 1,
        },
        data: mapData,
      },
    ],
  }
}

export default function FriendsMapPage({ refresh }: { refresh?: () => void }) {
  const { t } = useI18n()
  const [friends, setFriends] = useState<Data[]>([]),
    [logs, setLogs] = useState<Data[]>([]),
    [bills, setBills] = useState<Data[]>([])
  const [focus, select] = useState('上海'),
    [filter, search] = useState(''),
    [mode,toggle]=useState(0),
    [ready, setReady] = useState(false)
  const graph=mode===2
  const [expanded, expand] = useState<string[]>([]),
    [all, showAll] = useState(false),
    [editing, edit] = useState<number>()
  const [busy, setBusy] = useState(false)

  async function load(initial = false) {
    const [fs, ls, ts] = await Promise.all(['friends', 'friend_interactions', 'transactions'].map((path) => api<Data[]>(path)))
    setFriends(fs)
    setLogs(ls.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id))
    setBills(ts)
    const target = fs.find((f) => f.id === Number(location.hash.split('/')[2]))
    if (initial && target) {
      select(target.city)
      edit(target.id)
    }
  }

  useEffect(() => {
    load(true).catch(failure)
    if (getMap('china')) setReady(true)
    else
      fetch('/geo/china.json')
        .then((r) => r.json())
        .then((data) => {
          registerMap('china', data)
          setReady(true)
        })
        .catch(failure)
  }, [])

  const pinned = new Set(friends.filter((f) => f.pinned).map((f) => f.city))
  const groups = useMemo(() => {
    const result = new Map<string, Data[]>()
    for (const f of friends) {
      if (![f.name, f.organization, f.city, f.province, f.role].join(' ').toLowerCase().includes(filter.trim().toLowerCase())) continue
      if (!result.has(f.city)) result.set(f.city, [])
      result.get(f.city)!.push(f)
    }
    return result
  }, [friends, filter])

  const active = groups.has(focus) ? focus : Array.from(groups.keys())[0]
  const activeProvince = useMemo(() => {
    const first = groups.get(active)?.[0]
    return toFullProvince(first?.province || active)
  }, [groups, active])

  const order = [...groups.keys()].sort(
    (a, b) => Number(b === active) - Number(a === active) || Number(pinned.has(b)) - Number(pinned.has(a)),
  )

  const flatFriends = useMemo(() => [...groups.values()].flat(), [groups])
  const option = useMemo(
    () => (graph ? network(flatFriends) : choroplethAtlas(flatFriends, activeProvince)),
    [graph, flatFriends, activeProvince],
  )
  const current = friends.find((f) => f.id === editing)
  const close = () => edit(undefined)

  async function retainPin(member: Data) {
    if (!member.pinned) return
    const others = friends.filter((f) => f.city === member.city && f.id !== member.id)
    if (others.length && !others.some((f) => f.pinned)) {
      await api('friends/' + others[0].id, 'PATCH', { pinned: true })
    }
  }

  async function mutate(action: () => Promise<void>, dismiss = false) {
    setBusy(true)
    try {
      await action()
      await load()
      refresh?.()
      if (dismiss) close()
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="title benchTitle">
        <h1 className="flex items-center gap-2"><MapPinned />{t('Network Map', '人脉地图')}</h1>
        <FieldInput
          className="push outlineBtn"
          type="search"
          placeholder={t('Search city, organization, or name…', '搜索城市、单位或姓名…')}
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        <div className="knowledge-modes">
        {[t('Satellite','卫星影像'),t('Atlas Map', '地理热力图'), t('Relationship Graph', '关系图谱')].map((label, i) => (
          <Button size="sm" key={i} variant={mode === i ? 'secondary' : 'ghost'} aria-pressed={mode===i} onPress={() => toggle(i)}>
            {i === 0 ? <Orbit size={15}/> : i === 1 ? <MapIcon size={15}/> : <Network size={15}/>}
            {label}
          </Button>
        ))}
        </div>
        <Button size="sm" className="knowledge-primary" onPress={() => edit(0)}>
          <Plus />
          {t('Add Contact', '添加好友')}
        </Button>
      </div>
      <div className="bench">
        <section className="atlas">
          {mode===0 && <Satellite groups={groups} active={active} select={select} fallback={()=>toggle(1)}/>}
          {mode!==0 && (ready || graph) && (
            <EChart
              key={String(graph)}
              option={option}
              onClick={(e) => {
                if (graph) {
                  const id = (e.data as Data)?.friendId
                  if (id) edit(id)
                } else if (e.name) {
                  const hit = friends.find((f) => toFullProvince(f.province || f.city) === e.name)
                  if (hit) {
                    select(hit.city)
                    document.getElementById('directory')?.scrollTo(0, 0)
                  }
                }
              }}
            />
          )}
        </section>
        <section id="directory">
          <h2 className="flex items-center justify-between">{t('Contact Radar', '人脉雷达')}<Chip size="sm" variant="soft">{t(`${order.length} cities`, `${order.length} 座城市`)}</Chip></h2>
          {!order.length && <small>{t('No matching contacts found.', '没有匹配的联系人。')}</small>}
          {order
            .filter((city) => all || filter || city === active || pinned.has(city))
            .map((city) => {
              const rows = groups.get(city)!,
                open = expanded.includes(city)
              return (
                <div key={city} className="cityGroup">
                  <Action className="cityHead" onClick={() => select(city)}>
                    {city === active && <i />}
                    {city} · {rows.length} {t(rows.length === 1 ? 'contact' : 'contacts', '人')}
                    <small className="push">
                      {city === active ? t('Active', '当前选中') : pinned.has(city) ? t('Pinned', '已置顶') : t('View city', '查看城市')}
                    </small>
                  </Action>
                  {rows.slice(0, open ? undefined : 2).map((f) => (
                    <Action className="person" key={f.id} onClick={() => edit(f.id)}>
                      <b>{f.name[0]}</b>
                      <span>
                        <strong>{f.name}</strong>
                        <br />
                        {[f.organization, f.role].filter(Boolean).join(' · ')}
                        <small>{activity(f, logs.find((l) => l.friendId === f.id))}</small>
                      </span>
                    </Action>
                  ))}
                  {rows.length > 2 && (
                    <Action
                      className="add"
                      onClick={() => expand(open ? expanded.filter((n) => n !== city) : [...expanded, city])}
                    >
                      {open ? <ChevronUp /> : <ChevronDown />}
                      {open ? t('Collapse', '收起') : t(`Show all ${rows.length}`, `展开全部 ${rows.length} 人`)}
                    </Action>
                  )}
                </div>
              )
            })}
          {!filter && order.some((c) => c !== active && !pinned.has(c)) && (
            <Action className="inlineAction" onClick={() => showAll(!all)}>
              {all ? t('Show active & pinned cities only', '仅显示当前与置顶城市') : t(`All Cities · ${order.length}`, `全部城市 · ${order.length}`)}
            </Action>
          )}
        </section>
      </div>
      {editing !== undefined && (
        <Modal drawer={!!current} title={current?.name || t('Add Contact', '添加好友')} close={close}>
          <form
            className="benchForm"
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
              const city = data.city.trim().replace(/市$/, '')
              if (!Object.hasOwn(cities, city)) return alert('Please pick a city from the autocomplete list.')
              const [province, lng, lat] = cities[city]
              mutate(async () => {
                if (current && current.city !== city) await retainPin(current)
                await api(current ? 'friends/' + current.id : 'friends', current ? 'PATCH' : 'POST', {
                  ...data,
                  name: data.name.trim(),
                  city,
                  province,
                  lng,
                  lat,
                  tags: data.tags.split(/[、,，\s]+/).filter(Boolean),
                  birthday: data.birthday || null,
                  pinned: current?.city === city ? current.pinned : pinned.has(city),
                })
                search('')
                select(city)
              }, true)
            }}
          >
            {Object.entries({
              name: t('Name', '姓名'),
              city: t('City (China Geo Directory)', '城市'),
              organization: t('Organization / University', '单位 / 院校'),
              role: t('Role / Focus', '职位 / 方向'),
              tags: t('Circle Tags (comma-separated)', '圈层标签（逗号分隔）'),
              birthday: t('Birthday', '生日'),
              notes: t('Notes', '备注'),
            }).map(([key, title]) => (
              <label key={key}>
                {title}
                <FieldInput
                  name={key}
                  required={['name', 'city'].includes(key)}
                  pattern={key === 'name' ? '.*\\S.*' : undefined}
                  list={key === 'city' ? 'cities' : undefined}
                  type={key === 'birthday' ? 'date' : 'text'}
                  defaultValue={current?.[key] ?? ''}
                  placeholder={key === 'tags' ? 'Classmate, Alumni, Internship' : ''}
                />
              </label>
            ))}
            <datalist id="cities">
              {Object.keys(cities).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </datalist>
            <Action disabled={busy} className="primary">
              {t('Save Contact', '保存好友')}
            </Action>
          </form>
          {current && (
            <>
              <div className="benchTools">
                <Action
                  disabled={busy}
                  onClick={() =>
                    mutate(async () => {
                      const unpin = pinned.has(current.city)
                      await Promise.all(
                        friends
                          .filter((f) => f.city === current.city && (unpin ? f.pinned : f.id === current.id))
                          .map((f) => api('friends/' + f.id, 'PATCH', { pinned: !unpin })),
                      )
                    })
                  }
                >
                  {pinned.has(current.city) ? 'Unpin ' : 'Pin '}
                  {current.city}
                </Action>
                <Action
                  className="push"
                  disabled={busy}
                  onClick={() =>
                    confirm('Delete this contact and all interaction history?') &&
                    mutate(async () => {
                      await retainPin(current)
                      await api('friends/' + current.id, 'DELETE')
                    }, true)
                  }
                >
                  Delete Contact
                </Action>
              </div>
              <h2>{t('Interaction Log', '互动记录')}</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget,
                    content = String(new FormData(form).get('content')).trim()
                  if (content)
                    mutate(async () => {
                      const date = dateKey()
                      await api('friend_interactions', 'POST', { date, content, friendId: current.id })
                      await api('friends/' + current.id, 'PATCH', { lastContact: date })
                      form.reset()
                    })
                }}
              >
                <FieldInput name="content" required placeholder={t('What did you catch up on today?', '今天聊了什么？')} />
                <Action disabled={busy} className="outlineBtn">
                  {t('Log Interaction', '记录新互动')}
                </Action>
              </form>
              {logs
                .filter((l) => l.friendId === current.id)
                .map((l) => (
                  <p key={l.id}>
                    <time>{l.date}</time> · {l.content}
                  </p>
                ))}
              <h2>{t('Shared Bills & Splits', 'AA / 人情记录')}</h2>
              {bills
                .filter((b) => b.friendId === current.id)
                .map((b) => (
                  <p key={b.id}>
                    {b.date} · {b.notes || b.category} · {b.type === 'income' ? '+' : '−'}
                    {money(b.amount)} · {b.settlementStatus === 'settled' ? 'Settled' : 'Pending'}
                  </p>
                ))}
              {!bills.some((b) => b.friendId === current.id) && <small>No linked transactions yet.</small>}
            </>
          )}
        </Modal>
      )}
    </>
  )
}
