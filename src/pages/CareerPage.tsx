import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Trash2,
  Compass,
  Sparkles,
  Search,
  ExternalLink,
  CheckCircle2,
  Circle,
  Calculator,
  Layers,
  BriefcaseBusiness,
  FileText,
} from 'lucide-react'
import { api, failure, type Data } from '../api'
import { useI18n } from '../i18n'
import EChart from '../components/EChart'
import Modal from '../components/Modal'
import { download } from '../utils/formAutofill'
import './stage4.css'

const trackLabels: Record<string, string> = {
  "Track A · 3D Vision / 3DGS": "A · 三维视觉与 3DGS",
  "Track A · 3D Vision, 3DGS & Low-Altitude Embodied Perception (Best Fit)": "三维视觉、3DGS 与低空具身感知",
  "Campus Algorithm TC: 350k–600k+ CNY (DJI / Huawei / Autonomous Driving)": "算法岗校招年薪参考 35万–60万元以上",
  "Senior Spring (Now – Jun 2027)": "大四下学期（至 2027 年 6 月）",
  "Open-source LiDAR-Guided 3DGS code with clean English README & demo video": "开源激光雷达引导的 3DGS 代码，附英文说明和演示视频",
  "Master modern C++17/20, CMake, and PCL / Open3D geometry internals": "掌握 C++17/20、CMake 和 PCL / Open3D 几何算法",
  "Secure a summer / pre-grad internship in 3D vision or UAV perception": "争取三维视觉或无人机感知方向的暑期或毕业前实习",
  "M.Eng. Year 1 (Sep 2027 – Jun 2028)": "研一（2027 年 9 月至 2028 年 6 月）",
  "Target 1 flagship venue (CVPR / ICRA / IROS / ISPRS) on dynamic 3DGS or low-altitude embodied perception": "围绕动态 3DGS 或低空具身感知，向 CVPR、ICRA、IROS 或 ISPRS 投稿一篇",
  "Build end-to-end engineering proficiency in ROS2, CUDA kernels, and multi-sensor calibration": "完成 ROS2、CUDA 内核开发与多传感器标定的综合实践",
  "M.Eng. Year 2 & Campus Recruiting (2028–2029)": "研二与校招（2028–2029 年）",
  "Convert a summer internship at DJI, Huawei IAS, XPeng, or Meituan UAV into a full-time return offer": "争取在大疆、华为智能汽车、小鹏或美团无人机实习并转正",
  "Drill 50 classic 3D geometry & point-cloud coding problems to aim for SP / SSP offers": "练习 50 道三维几何与点云编程题，争取高薪录用",
  "Track B · AI Agent / LLM4GIS": "B · 智能体与空间大模型",
  "Track B · AI Agents, LLM4GIS & 3D Digital Twin Architecture": "智能体、空间大模型与三维数字孪生架构",
  "Campus Engineering TC: 260k–450k CNY (Amap / Baidu Maps / ByteDance / SuperMap)": "工程岗校招年薪参考 26万–45万元",
  "Build a public open-source MCP Agent benchmark showcase": "打造开源的 MCP 智能体评测示例",
  "Strengthen TypeScript, React/Vue3, and CesiumJS 3D Tiles streaming optimization": "强化 TypeScript、React/Vue3 和 CesiumJS 三维瓦片加载优化能力",
  "M.Eng. Years 1–2 (2027 – 2028)": "研一至研二（2027–2028 年）",
  "Deepen agent evaluation harnesses, spatial RAG retrieval, and domain model fine-tuning": "深入学习智能体评测、空间检索增强生成与领域模型微调",
  "Land an engineering internship at a leading mapping or AI-application product team": "争取进入地图或 AI 应用团队实习",
  "Graduation Recruiting (Fall 2029)": "秋招（2029 年秋季）",
  "Apply across AI Application Engineering, 3D Visualization, and Spatial Intelligence Architect roles": "投递 AI 应用开发、三维可视化和空间智能架构岗位",
  "Track C · Ph.D. / Research Institutes": "C · 读博与科研院所",
  "Track C · Ph.D. Track or National Geospatial Research Institutes (Steady WLB)": "博士深造或地理信息科研院所",
  "Institutes / State Enterprises: 180k–320k CNY (High stability, GBA / Chongqing friendly)": "科研院所及国企年薪参考 18万–32万元",
  "Senior Spring – M.Eng. Year 1": "大四下学期至研一",
  "Maintain strong GPA and academic writing while expanding 3DGS + remote sensing publications": "保持成绩，提升学术写作能力，发表 3DGS 与遥感方向论文",
  "Nurture faculty & industry mentor connections regularly via Network Map": "定期联系导师和行业前辈",
  "M.Eng. Year 2 Decision Gate": "研二方向选择",
  "If top-tier papers land and research excites you → apply for Ph.D. programs (HK / overseas / top domestic labs)": "若论文成果突出且有科研兴趣，申请香港、海外或国内重点实验室的博士项目",
  "If prioritizing early career & WLB → target GBA or Chengdu–Chongqing premier surveying institutes": "若倾向就业和生活平衡，关注大湾区或成渝地区的测绘院所"
}
const stages: Record<string, string> = {
  prepare: 'Prepare',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
}

const CAREER_TRACKS = [
  {
    id: '3d-embodied',
    short: 'Track A · 3D Vision / 3DGS',
    name: 'Track A · 3D Vision, 3DGS & Low-Altitude Embodied Perception (Best Fit)',
    tagline: 'Focused on 3D reconstruction, point-cloud perception, and embodied intelligence algorithm roles.',
    salaryBand: 'Campus Algorithm TC: 350k–600k+ CNY (DJI / Huawei / Autonomous Driving)',
    milestones: [
      {
        phase: 'Senior Spring (Now – Jun 2027)',
        items: [
          'Open-source LiDAR-Guided 3DGS code with clean English README & demo video',
          'Master modern C++17/20, CMake, and PCL / Open3D geometry internals',
          'Secure a summer / pre-grad internship in 3D vision or UAV perception',
        ],
      },
      {
        phase: 'M.Eng. Year 1 (Sep 2027 – Jun 2028)',
        items: [
          'Target 1 flagship venue (CVPR / ICRA / IROS / ISPRS) on dynamic 3DGS or low-altitude embodied perception',
          'Build end-to-end engineering proficiency in ROS2, CUDA kernels, and multi-sensor calibration',
        ],
      },
      {
        phase: 'M.Eng. Year 2 & Campus Recruiting (2028–2029)',
        items: [
          'Convert a summer internship at DJI, Huawei IAS, XPeng, or Meituan UAV into a full-time return offer',
          'Drill 50 classic 3D geometry & point-cloud coding problems to aim for SP / SSP offers',
        ],
      },
    ],
  },
  {
    id: 'llm-gis',
    short: 'Track B · AI Agent / LLM4GIS',
    name: 'Track B · AI Agents, LLM4GIS & 3D Digital Twin Architecture',
    tagline: 'Focused on LLM agent orchestration, MCP toolchains, and 3D web/digital twin full-stack delivery.',
    salaryBand: 'Campus Engineering TC: 260k–450k CNY (Amap / Baidu Maps / ByteDance / SuperMap)',
    milestones: [
      {
        phase: 'Senior Spring (Now – Jun 2027)',
        items: [
          'Build a public open-source MCP Agent benchmark showcase',
          'Strengthen TypeScript, React/Vue3, and CesiumJS 3D Tiles streaming optimization',
        ],
      },
      {
        phase: 'M.Eng. Years 1–2 (2027 – 2028)',
        items: [
          'Deepen agent evaluation harnesses, spatial RAG retrieval, and domain model fine-tuning',
          'Land an engineering internship at a leading mapping or AI-application product team',
        ],
      },
      {
        phase: 'Graduation Recruiting (Fall 2029)',
        items: [
          'Apply across AI Application Engineering, 3D Visualization, and Spatial Intelligence Architect roles',
        ],
      },
    ],
  },
  {
    id: 'stable-research',
    short: 'Track C · Ph.D. / Research Institutes',
    name: 'Track C · Ph.D. Track or National Geospatial Research Institutes (Steady WLB)',
    tagline: 'Balances academic influence and long-term stability, backed by Zondy Group & Guangdong Forestry Institute field experience.',
    salaryBand: 'Institutes / State Enterprises: 180k–320k CNY (High stability, GBA / Chongqing friendly)',
    milestones: [
      {
        phase: 'Senior Spring – M.Eng. Year 1',
        items: [
          'Maintain strong GPA and academic writing while expanding 3DGS + remote sensing publications',
          'Nurture faculty & industry mentor connections regularly via Network Map',
        ],
      },
      {
        phase: 'M.Eng. Year 2 Decision Gate',
        items: [
          'If top-tier papers land and research excites you → apply for Ph.D. programs (HK / overseas / top domestic labs)',
          'If prioritizing early career & WLB → target GBA or Chengdu–Chongqing premier surveying institutes',
        ],
      },
    ],
  },
]

const JOB_PLATFORMS = [
  { name: 'Nowcoder Campus', buildUrl: (kw: string) => `https://www.nowcoder.com/jobs/school/jobs?search=${encodeURIComponent(kw)}` },
  { name: 'Boss Zhipin', buildUrl: (kw: string) => `https://www.zhipin.com/web/geek/job?query=${encodeURIComponent(kw)}` },
  { name: 'Shixiseng', buildUrl: (kw: string) => `https://www.shixiseng.com/interns?keyword=${encodeURIComponent(kw)}` },
  { name: 'Liepin', buildUrl: (kw: string) => `https://www.liepin.com/zhaopin/?key=${encodeURIComponent(kw)}` },
  { name: 'OfferShow TC', buildUrl: (kw: string) => `https://www.offershow.cn/search?keyword=${encodeURIComponent(kw)}` },
]

function RadarCompare({
  offers,
  criteria,
  updateWeight,
  updateScore,
  busy,
}: {
  offers: Data[]
  criteria: Data[]
  updateWeight: (c: Data, weight: number) => void
  updateScore: (job: Data, name: string, score: number) => void
  busy: boolean
}) {
  const { t } = useI18n()
  const sumWeight = criteria.reduce((n, c) => n + c.weight, 0)
  const weighted = (job: Data) =>
    sumWeight ? criteria.reduce((n, c) => n + Number(job.scores?.[c.name] ?? 0) * c.weight, 0) / sumWeight : 0
  const colors = ['#2563EB', '#64748B', '#0EA5E9']
  const styles = ['solid', 'dashed', 'dotted'] as const
  const option = useMemo(
    () => ({
      animation: false,
      tooltip: { trigger: 'item', confine: true },
      radar: {
        radius: '64%',
        splitNumber: 4,
        axisName: { color: '#475569', fontSize: 12 },
        axisLine: { lineStyle: { color: '#DFE6F0' } },
        splitLine: { lineStyle: { color: '#DFE6F0' } },
        splitArea: { areaStyle: { color: ['#FFFFFF', '#F8FAFC'] } },
        indicator: criteria.map((c) => ({ name: c.name, max: 10 })),
      },
      series: [
        {
          type: 'radar',
          symbol: 'none',
          data: offers.map((job, i) => ({
            name: job.company.slice(0, 8),
            value: criteria.map((c) => Number(job.scores?.[c.name] ?? 0)),
            lineStyle: { color: colors[i], width: i ? 1.5 : 2.2, type: styles[i] },
            areaStyle: i ? { opacity: 0 } : { color: '#2563EB', opacity: 0.1 },
          })),
        },
      ],
    }),
    [offers, criteria],
  )
  const points = offers.map(weighted)
  return (
    <div className="comparison">
      <div className="radar">
        <div>{criteria.length >= 3 && <EChart option={option} />}</div>
        <small>
          {offers.map((o, i) => (
            <span key={o.id} style={{ borderColor: colors[i] }}>
              {o.company.slice(0, 10)}
            </span>
          ))}
        </small>
      </div>
      <div className="matrix">
        <table>
          <thead>
            <tr>
              <th>{t("Criterion", '评价维度')}</th>
              <th>{t("Weight", '权重')}</th>
              {offers.map((o) => (
                <th key={o.id}>{o.company.slice(0, 8)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {criteria.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>
                  <input
                    key={c.id + '-' + c.weight}
                    type="number"
                    min="0"
                    max="100"
                    disabled={busy}
                    defaultValue={c.weight}
                    onBlur={(e) => {
                      const v = Number(e.target.value)
                      if (v >= 0 && v <= 100 && v !== c.weight) updateWeight(c, v)
                      else e.target.value = String(c.weight)
                    }}
                  />
                  %
                </td>
                {offers.map((o) => {
                  const val = Number(o.scores?.[c.name] ?? 0)
                  return (
                    <td key={o.id}>
                      <input
                        key={o.id + '-' + c.name + '-' + val}
                        type="number"
                        min="0"
                        max="10"
                        step=".5"
                        disabled={busy}
                        defaultValue={val}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          if (v >= 0 && v <= 10 && v !== val) updateScore(o, c.name, v)
                          else e.target.value = String(val)
                        }}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Weighted</th>
              <th>{Math.round(sumWeight)}%</th>
              {points.map((v, i) => (
                <th key={offers[i].id} style={{ color: v === Math.max(...points) ? '#2563EB' : undefined }}>
                  {v.toFixed(2)}
                </th>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

export default function CareerPage({ refresh }: { refresh?: () => void }) {
  const { t } = useI18n()
  const localize = (value: string) => t(value, trackLabels[value] ?? value)
  const stageNames: Record<string,string> = {prepare:'准备中', applied:'已投递', interview:'面试中', offer:'已录用'}
  const [view, setView] = useState<'plan' | 'agent' | 'board' | 'resume'>('plan')
  const [jobs, setJobs] = useState<Data[]>([])
  const [criteria, setCriteria] = useState<Data[]>([])
  const [friends, setFriends] = useState<Data[]>([])
  const [profile, setProfile] = useState<Data>()
  const [papers, setPapers] = useState<Data[]>([])
  const [certs, setCerts] = useState<Data[]>([])
  const [selected, setSelected] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [trackId, setTrackId] = useState('3d-embodied')
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('grados-career-checks') || '{}')
    } catch {
      return {}
    }
  })

  const [prefCity, setPrefCity] = useState(t('Shenzhen / Guangzhou / Chongqing / Shanghai', '深圳 / 广州 / 重庆 / 上海'))
  const [prefGoal, setPrefGoal] = useState('Technical Growth First')
  const [recResult, setRecResult] = useState<{ summary: string; companies: Data[] } | null>(null)
  const [jdUrl, setJdUrl] = useState('')
  const [jdRaw, setJdRaw] = useState('')
  const [jdKeyword, setJdKeyword] = useState(t('3DGS 3D Reconstruction Algorithm Intern', '3DGS 三维重建算法实习'))
  const [jdAnalysis, setJdAnalysis] = useState<Data | null>(null)
  const [newSkill, setNewSkill] = useState('')

  const [grossMonthly, setGrossMonthly] = useState(25000)
  const [monthsPay, setMonthsPay] = useState(14)
  const [rentMonthly, setRentMonthly] = useState(2800)

  const [modal, setModal] = useState<'' | 'add' | 'edit' | 'jd'>('')
  const [draft, setDraft] = useState<Data>({})
  const [tailorJd, setTailorJd] = useState('')
  const [tailored, setTailored] = useState<Map<number, { skills: string[]; focus: string }>>(new Map())
  const [busy, setBusy] = useState(false)

  async function load(first = false) {
    const [js, cs, fs, p, ps, cr] = await Promise.all(
      ['job_applications', 'offer_criteria', 'friends', 'profile', 'papers', 'credentials'].map((k) => api<any>(k)),
    )
    const activeJobs = js.filter((j: Data) => !j.archived)
    setJobs(activeJobs)
    setCriteria(cs)
    setFriends(fs)
    setProfile(p)
    setPapers(ps)
    setCerts(cr.filter((x: Data) => x.type === 'certificate'))
    const offers = activeJobs.filter((j: Data) => j.stage === 'offer')
    if (first) {
      setSelected(offers[0]?.id ?? activeJobs[0]?.id ?? 0)
      setPicked(offers.slice(0, 2).map((j: Data) => j.id))
    }
  }

  useEffect(() => {
    load(true).catch(failure)
  }, [])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      failure(e)
    } finally {
      setBusy(false)
    }
  }

  function toggleStep(key: string) {
    setCheckedSteps((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      localStorage.setItem('grados-career-checks', JSON.stringify(next))
      return next
    })
  }

  async function generateCompanyRecs() {
    await run(async () => {
      const res = await api<{ summary: string; companies: Data[] }>('ai/career-recommend', 'POST', {
        track: trackId,
        city: prefCity,
        preference: prefGoal,
      })
      setRecResult(res)
    })
  }

  async function analyzeJd() {
    if (!jdUrl.trim() && !jdRaw.trim()) return alert(t('Please enter a public job posting URL or paste the JD text.', '请输入岗位链接或职位描述'))
    await run(async () => {
      const res = await api<Data>('jobs/fetch-jd', 'POST', { url: jdUrl.trim(), rawText: jdRaw.trim() })
      setJdAnalysis(res)
    })
  }

  async function addSkillToProfile() {
    const s = newSkill.trim()
    if (!s || !profile) return
    const nextSkills = Array.from(new Set([...(profile.skills || []), s]))
    setNewSkill('')
    await run(async () => {
      const updated = await api('profile', 'PUT', { skills: nextSkills })
      setProfile(updated)
    })
  }

  const currentTrack = CAREER_TRACKS.find((t) => t.id === trackId) || CAREER_TRACKS[0]
  const currentJob = jobs.find((j) => j.id === selected) ?? jobs[0]
  const offers = jobs.filter((j) => j.stage === 'offer')
  const compared = offers.filter((j) => picked.includes(j.id))
  const chosenOffers = compared.length ? compared : offers.slice(0, 2)

  const socialAndFund = Math.round(grossMonthly * 0.225)
  const taxable = Math.max(0, grossMonthly - socialAndFund - 5000)
  const estTax = Math.round(taxable <= 3000 ? taxable * 0.03 : taxable <= 12000 ? taxable * 0.1 - 210 : taxable * 0.2 - 1410)
  const netMonthly = Math.max(0, grossMonthly - socialAndFund - estTax)
  const freeCashMonthly = Math.max(0, netMonthly - rentMonthly)
  const annualGrossK = Math.round((grossMonthly * monthsPay) / 1000)

  const mySkills: string[] = profile?.skills || []
  const skillBuckets = [
    {
      title: t('3D Vision & Perception', '三维重建与视觉感知'),
      items: mySkills.filter((s) => /3DGS|NeRF|Open3D|PCL|OpenCV|PyTorch|SLAM|LiDAR|CloudCompare/i.test(s)),
    },
    {
      title: t('GIS & Remote Sensing', 'GIS 空间与遥感平台'),
      items: mySkills.filter((s) => /ArcGIS|QGIS|ENVI|Cesium|GIS|PostGIS/i.test(s)),
    },
    {
      title: t('Engineering & AI Agents', '工程开发与 AI 多智能体'),
      items: mySkills.filter((s) => !/3DGS|NeRF|Open3D|PCL|OpenCV|PyTorch|SLAM|LiDAR|CloudCompare|ArcGIS|QGIS|ENVI|Cesium|GIS|PostGIS/i.test(s)),
    },
  ]

  const customResume = currentJob ? tailored.get(currentJob.id) : undefined
  const skillsOrdered = customResume?.skills ?? mySkills
  const projects = profile?.projects ?? []

  function exportPortfolio() {
    const cv = document.getElementById('cv')?.innerHTML || ''
    const html =
      '<!doctype html><meta charset="utf-8"><title>Digital Portfolio</title><style>@page{size:A4;margin:18mm}body{max-width:174mm;margin:auto;font:15px/1.65 "Newsreader",Georgia,serif;color:#0F172A}article>div+div,small+div{border-top:1px solid #DFE6F0;margin-top:18px;break-inside:avoid}h3{margin:12px 0 3px}p{margin:4px 0}.targeted{border-left:2.5px solid #2563EB;padding-left:10px}</style><article>' +
      cv +
      '</article>'
    download(new Blob([html], { type: 'text/html;charset=utf-8' }), `${profile?.name || 'Personal'}-Portfolio.html`)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="title !mb-0 flex-wrap">
        <h1 className="inline-flex items-center gap-2">
          <Compass className="!w-6 !h-6 text-[var(--accent)]" />
          {t('Career & Planning', '求职与职业规划')}
        </h1>
        <div className="seg-tabs">
          <button aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
            <Layers className="!w-3.5 !h-3.5 inline mr-1" />
            {t('Roadmap & Stack', '职业规划与技术栈')}
          </button>
          <button aria-pressed={view === 'agent'} onClick={() => setView('agent')}>
            <Sparkles className="!w-3.5 !h-3.5 inline mr-1" />
            {t('AI Recommender & JD', '公司推荐与岗位分析')}
          </button>
          <button aria-pressed={view === 'board'} onClick={() => setView('board')}>
            <BriefcaseBusiness className="!w-3.5 !h-3.5 inline mr-1" />
            {t('Pipeline & Offer Radar', '投递与录用对比')}
          </button>
          <button aria-pressed={view === 'resume'} onClick={() => setView('resume')}>
            <FileText className="!w-3.5 !h-3.5 inline mr-1" />
            {t('Dynamic Resume', '动态简历')}
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            className="outlineBtn text-sm inline-flex items-center gap-1"
            onClick={() => {
              setDraft({ stage: 'prepare', resumeVersion: 'v3', date: new Date().toLocaleDateString('sv-SE') })
              setModal('add')
            }}
          >
            <Plus className="!w-4 !h-4" /> {t('Add Application', '新增投递')}
          </button>
          {view === 'resume' && (
            <button className="primary text-sm" onClick={() => window.print()}>
              {t('Export PDF', '导出 PDF')}
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Career Planning + Tech Stack + Multi-Track Preset Roadmap + Salary Reality Estimator */}
      {view === 'plan' && (
        <div className="flex flex-col gap-5">
          <div
            className="rounded-2xl border border-[#DCE7F7] p-6 relative overflow-hidden"
            style={{
              backgroundColor: '#F7F9FC',
              backgroundImage: "url('/editorial-bg.jpg')",
              backgroundSize: 'cover',
              backgroundPosition: 'right center',
            }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#F7F9FC]/95 via-[#F7F9FC]/88 to-[#F7F9FC]/45 pointer-events-none" />
            <div className="relative z-10 max-w-3xl">
              <div className="flex items-center gap-2 mb-2">
                <span className="pill-blue">{t('Graduate Career Compass', '毕业生职业罗盘')}</span>
              </div>
              <h2 className="text-[22px] font-serif-formal font-bold text-[var(--ink)] mb-1.5">
                {profile?.name || t('Your Profile', '个人档案')} · {t('Positioning & Technical Profile', '技能概览')}
              </h2>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                {profile?.bio}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-[1.5fr_1fr] gap-5 items-start">
            <section>
              <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                <div>
                  <h2>{t('Tech Stack (Synced with Master Profile)', '我的技术栈（同步自个人档案）')}</h2>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void addSkillToProfile()}
                    placeholder={t("Add skill e.g. ROS2 / CUDA\u2026", '新增技能')}
                    className="px-2.5 py-1 text-xs border border-[var(--line)] rounded-lg bg-[var(--canvas)] focus:bg-white focus:border-[var(--accent)] outline-none w-44"
                  />
                  <button className="outlineBtn !py-1 !px-2.5 text-xs text-[var(--accent)] font-semibold" onClick={addSkillToProfile}>
                    {t("+ Add", '添加')}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {skillBuckets.map((b) => (
                  <div key={b.title} className="p-3.5 rounded-xl bg-white/60 border border-[var(--line)]">
                    <div className="font-serif-formal font-bold text-sm text-[#1E3A8A] mb-2.5">{b.title}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {b.items.map((sk) => (
                        <span
                          key={sk}
                          className="text-xs px-2.5 py-1 rounded-lg bg-white border border-[#DBEAFE] text-[var(--ink)] font-medium"
                        >
                          {sk}
                        </span>
                      ))}
                      {!b.items.length && <small>{t("None yet", '暂无')}</small>}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="inline-flex items-center gap-1.5 mb-1">
                <Calculator className="!w-4 h-4 text-[var(--accent)]" />
                {t('Take-Home Pay & Cashflow Estimator', '薪资到手与留存估算器')}
              </h2>
              <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                <label>
                  {t('Gross / mo (¥)', '税前月薪 (元)')}
                  <input
                    type="number"
                    step={1000}
                    value={grossMonthly}
                    onChange={(e) => setGrossMonthly(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-2 py-1.5 border border-[var(--line)] rounded-lg bg-white/80 tabular-nums"
                  />
                </label>
                <label>
                  {t('Pay Months', '发薪月数')}
                  <input
                    type="number"
                    min={12}
                    max={24}
                    value={monthsPay}
                    onChange={(e) => setMonthsPay(Number(e.target.value) || 12)}
                    className="mt-1 w-full px-2 py-1.5 border border-[var(--line)] rounded-lg bg-white/80 tabular-nums"
                  />
                </label>
                <label>
                  {t('Est. Rent (¥)', '预计房租 (元)')}
                  <input
                    type="number"
                    step={200}
                    value={rentMonthly}
                    onChange={(e) => setRentMonthly(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-2 py-1.5 border border-[var(--line)] rounded-lg bg-white/80 tabular-nums"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--accent-soft)] border border-[#BFDBFE] text-center tabular-nums">
                <div>
                  <small>{t('Annual Gross', '税前年包')}</small>
                  <div className="font-serif-formal font-bold text-base text-[#1E3A8A]">¥{annualGrossK}k</div>
                </div>
                <div>
                  <small>{t('Est. Net / mo', '约到手/月')}</small>
                  <div className="font-serif-formal font-bold text-base text-[var(--accent)]">¥{netMonthly.toLocaleString()}</div>
                </div>
                <div>
                  <small>{t('Post-Rent Cash', '扣房租结余')}</small>
                  <div className="font-serif-formal font-bold text-base text-[var(--ink)]">¥{freeCashMonthly.toLocaleString()}</div>
                </div>
              </div>
            </section>
          </div>

          <section>
            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
              <div>
                <h2>{t('Preset Multi-Track Career Roadmaps', '职业路线')}</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {CAREER_TRACKS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTrackId(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${trackId === t.id ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'bg-white border-[var(--line)] text-[var(--muted)]'}`}
                  >
                    {localize(t.short)}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white/75 border border-[#DCE7F7] mb-4 flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-serif-formal font-bold text-[16px] text-[#1E3A8A]">{localize(currentTrack.name)}</div>
              </div>
              <span className="pill-blue">{localize(currentTrack.salaryBand)}</span>
            </div>

            <div className="grid grid-cols-3 gap-4">
              {currentTrack.milestones.map((m) => (
                <div key={m.phase} className="p-4 rounded-xl border border-[var(--line)] bg-white/80 flex flex-col gap-2.5">
                  <div className="font-serif-formal font-bold text-sm text-[var(--accent)] pb-2 border-b border-[var(--line)]">
                    {localize(m.phase)}
                  </div>
                  {m.items.map((step) => {
                    const key = `${currentTrack.id}:${step}`
                    const done = !!checkedSteps[key]
                    return (
                      <button
                        key={step}
                        onClick={() => toggleStep(key)}
                        className="flex items-start gap-2 text-left text-xs leading-relaxed p-1.5 rounded-lg hover:bg-[var(--canvas)]"
                      >
                        {done ? (
                          <CheckCircle2 className="!w-4 !h-4 text-[var(--accent)] mt-0.5 flex-none" />
                        ) : (
                          <Circle className="!w-4 !h-4 text-[#94A3B8] mt-0.5 flex-none" />
                        )}
                        <span className={done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'}>{localize(step)}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: AI Company Recommendation Agent + Dynamic Job JD Fetcher */}
      {view === 'agent' && (
        <div className="grid grid-cols-[1.08fr_1fr] gap-5 items-start">
          <section className="gap-4">
            <div>
              <h2 className="inline-flex items-center gap-2">
                <Sparkles className="!w-4.5 !h-4.5 text-[var(--accent)]" />
                {t('AI Target Company Recommender', 'AI 适合公司推荐 Agent')}
              </h2>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label>
                {t("Target Track", '求职方向')}
                <select
                  className="mt-1 w-full h-9 px-2 border border-[var(--line)] rounded-lg bg-white"
                  value={trackId}
                  onChange={(e) => setTrackId(e.target.value)}
                >
                  <option value="3d-embodied">{t("3D Vision / 3DGS / Embodied", '三维视觉与具身智能')}</option>
                  <option value="llm-gis">{t("LLM4GIS / AI Agent / WebGIS", '空间大模型与智能体')}</option>
                  <option value="stable-research">{t("Ph.D. / Research Institutes", '读博与科研院所')}</option>
                </select>
              </label>
              <label>
                {t("Preferred Cities", '意向城市')}
                <input
                  value={prefCity}
                  onChange={(e) => setPrefCity(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 border border-[var(--line)] rounded-lg bg-white"
                />
              </label>
              <label>
                {t("Top Priority", '首要考虑')}
                <select
                  className="mt-1 w-full h-9 px-2 border border-[var(--line)] rounded-lg bg-white"
                  value={prefGoal}
                  onChange={(e) => setPrefGoal(e.target.value)}
                >
                  <option value="Technical Growth First">{t('Technical Growth First', '技术成长')}</option>
                  <option value="Max Compensation First">{t('Max Compensation First', '薪资待遇')}</option>
                  <option value="Work-Life Balance First">{t('Work-Life Balance First', '工作与生活平衡')}</option>
                </select>
              </label>
            </div>
            <button className="primary justify-center inline-flex items-center gap-1.5 text-sm" disabled={busy} onClick={generateCompanyRecs}>
              <Sparkles className="!w-4 !h-4" />
              {busy ? t('Analyzing your profile & matching employers…', '匹配中…') : t('Generate Tailored Company Shortlist', '推荐公司')}
            </button>

            {recResult && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[#BFDBFE] text-xs leading-relaxed text-[#1E3A8A]">
                  {recResult.summary}
                </div>
                {recResult.companies.map((c) => (
                  <div key={c.company} className="p-4 rounded-xl border border-[var(--line)] bg-white/80 hover:bg-white space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-serif-formal font-bold text-[15px] text-[var(--ink)]">{c.company}</div>
                        <div className="text-xs text-[var(--accent)] font-medium">{c.role}</div>
                      </div>
                      <span className="pill-blue tabular-nums">{c.match}{t("% Fit", '%匹配')}</span>
                    </div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">{c.reason}</p>
                    <div className="text-xs text-[var(--ink)]">
                      <strong>{t("Interview Focus:", '面试重点')} </strong>
                      {c.focus}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        className="outlineBtn !py-1 !px-2.5 text-xs text-[var(--accent)] font-semibold"
                        onClick={() =>
                          run(async () => {
                            await api('job_applications', 'POST', {
                              company: c.company,
                              position: c.role,
                              stage: 'prepare',
                              resumeVersion: 'v3',
                              date: new Date().toLocaleDateString('sv-SE'),
                            })
                            await load()
                            alert(t('Application added', '已加入投递'))
                          })
                        }
                      >
                        {t("+ Add to Pipeline", '加入投递')}
                      </button>
                      <button
                        className="outlineBtn !py-1 !px-2.5 text-xs inline-flex items-center gap-1"
                        onClick={() => {
                          setJdKeyword(c.searchKeyword || c.company)
                          const url = JOB_PLATFORMS[0].buildUrl(c.searchKeyword || c.company)
                          if (window.gradosWindow?.openExternal) void window.gradosWindow.openExternal(url)
                          else window.open(url, '_blank')
                        }}
                      >
                        {t("Search Open JDs", '搜索在招岗位')} <ExternalLink className="!w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="gap-4">
            <div>
              <h2 className="inline-flex items-center gap-2">
                <Search className="!w-4.5 !h-4.5 text-[var(--accent)]" />
                {t('Dynamic JD Fetcher & Skill Diagnostics', '岗位匹配分析')}
              </h2>
            </div>

            <div className="p-3.5 rounded-xl bg-white/70 border border-[var(--line)] space-y-2">
              <div className="flex items-center gap-2">
                <input
                  value={jdKeyword}
                  onChange={(e) => setJdKeyword(e.target.value)}
                  placeholder={t("Role keyword (e.g. 3DGS / GIS Agent)", '岗位关键词')}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-[var(--line)] rounded-lg bg-white"
                />
                <small>{t("Quick Portals", '招聘平台')}</small>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {JOB_PLATFORMS.map((pf) => (
                  <button
                    key={pf.name}
                    className="text-xs px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] inline-flex items-center gap-1 font-medium"
                    onClick={() => {
                      const url = pf.buildUrl(jdKeyword)
                      if (window.gradosWindow?.openExternal) void window.gradosWindow.openExternal(url)
                      else window.open(url, '_blank')
                    }}
                  >
                    {t(pf.name, ({'Nowcoder Campus':'牛客校招','Boss Zhipin':'BOSS直聘',Shixiseng:'实习僧',Liepin:'猎聘'} as Record<string,string>)[pf.name] ?? pf.name)} <ExternalLink className="!w-3 h-3" />
                  </button>
                ))}
              </div>
            </div>

            <label className="text-xs text-[var(--muted)]">
              {t("Public Job Posting URL (official careers pages & open boards)", '公开岗位链接')}
              <input
                value={jdUrl}
                onChange={(e) => setJdUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-lg bg-white"
              />
            </label>

            <label className="text-xs text-[var(--muted)]">
              {t("Or Paste Job Description Text Directly (instant analysis if a portal requires login)", '或粘贴职位描述')}
              <textarea
                rows={5}
                value={jdRaw}
                onChange={(e) => setJdRaw(e.target.value)}
                placeholder={t("Paste responsibilities & requirements (e.g. C++, Python, PyTorch, 3DGS/NeRF, PCL/Open3D\u2026)", '岗位职责和任职要求')}
                className="mt-1 w-full p-3 text-xs leading-relaxed border border-[var(--line)] rounded-xl bg-white/80 focus:bg-white focus:border-[var(--accent)] outline-none"
              />
            </label>

            <button className="primary justify-center inline-flex items-center gap-1.5 text-sm" disabled={busy} onClick={analyzeJd}>
              <Search className="!w-4 !h-4" />
              {busy ? t('Fetching & analyzing skill match…', '分析中…') : t('Fetch / Analyze JD & Score Fit', '分析岗位匹配度')}
            </button>

            {jdAnalysis && (
              <div className="p-4 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] space-y-2.5 text-xs">
                {!jdAnalysis.ok ? (
                  <div className="text-[#B45309] leading-relaxed">{jdAnalysis.blockedReason}</div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-serif-formal font-bold text-[15px] text-[var(--ink)]">
                          {jdAnalysis.company} · {jdAnalysis.position}
                        </div>
                        <small>{t("Estimated Comp:", '预计薪资')} {jdAnalysis.salary}</small>
                      </div>
                      <span className="pill-blue tabular-nums text-sm">{jdAnalysis.matchScore}{t("% Match", '%匹配')}</span>
                    </div>
                    <div className="text-[#1E3A8A] leading-relaxed">{jdAnalysis.advice}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(jdAnalysis.matchedSkills || []).map((s: string) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-[#DBEAFE] text-[#1E40AF] font-medium">
                          ✓ {s}
                        </span>
                      ))}
                      {(jdAnalysis.missingSkills || []).map((s: string) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] font-medium">
                          {t("Gap:", '待补技能')} {s}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        className="primary !py-1.5 !px-3 text-xs"
                        onClick={() =>
                          run(async () => {
                            const created = await api<Data>('job_applications', 'POST', {
                              company: jdAnalysis.company,
                              position: jdAnalysis.position,
                              stage: 'prepare',
                              salary: jdAnalysis.salary,
                              jdText: jdAnalysis.jdText,
                              jdUrl: jdAnalysis.url || '',
                              resumeVersion: 'v3',
                              date: new Date().toLocaleDateString('sv-SE'),
                            })
                            await load()
                            setSelected(created.id)
                            setView('board')
                          })
                        }
                      >
                        {t("Save to Pipeline", '加入投递')}
                      </button>
                      <button
                        className="outlineBtn !py-1.5 !px-3 text-xs text-[var(--accent)]"
                        onClick={() => {
                          setTailorJd(jdAnalysis.jdText || '')
                          setView('resume')
                          setModal('jd')
                        }}
                      >
                        {t("Tailor Resume to JD", '按岗位调整简历')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Kanban Board & Offer Radar */}
      {view === 'board' && (
        <div className="flex flex-col gap-5">
          <section>
            <h2>{t('Application Pipeline', '投递看板')}</h2>
            <div className="lanes">
              {Object.entries(stages).map(([key, label]) => {
                const items = jobs.filter((j) => j.stage === key)
                return (
                  <div key={key}>
                    <h3>
                      {t(label, stageNames[key])} <small>{items.length}</small>
                    </h3>
                    {items.map((j) => {
                      const referrer = friends.find((f) => f.id === j.friendId)?.name
                      return (
                        <div key={j.id} className={'jobRow' + (j.id === currentJob?.id ? ' selectedJob' : '')}>
                          <button className="jobLabel" onClick={() => setSelected(j.id)}>
                            {j.company} · {j.position}
                            <small>
                              {[referrer && `${t("Referral", "内推")} ${referrer}`, j.salary, j.resumeVersion].filter(Boolean).join(' · ')}
                            </small>
                          </button>
                          <div>
                            <select
                              aria-label={t('Change stage for ', '更改投递阶段 ') + j.company}
                              disabled={busy}
                              value={j.stage}
                              onChange={(e) =>
                                run(async () => {
                                  await api('job_applications/' + j.id, 'PATCH', { stage: e.target.value })
                                  await load()
                                  refresh?.()
                                })
                              }
                            >
                              {Object.entries(stages).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {t(v, stageNames[k])}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => {
                                setDraft({ ...j, friendId: j.friendId ?? '' })
                                setModal('edit')
                              }}
                            >
                              {t("Edit", '编辑')}
                            </button>
                            <button
                              aria-label={t('Delete ', '删除 ') + j.company}
                              onClick={() =>
                                confirm(t('Delete this application?', '删除这条投递记录？')) &&
                                run(async () => {
                                  await api('job_applications/' + j.id, 'DELETE')
                                  await load()
                                  refresh?.()
                                })
                              }
                            >
                              <Trash2 />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </section>

          <section>
            <h2>{t('Offer Weighted Comparison Radar', '录用对比')}</h2>
            {offers.length > 2 && (
              <div className="choices">
                {offers.map((o) => {
                  const on = chosenOffers.some((x) => x.id === o.id)
                  return (
                    <label key={o.id}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={(!on && chosenOffers.length >= 3) || (on && chosenOffers.length <= 1)}
                        onChange={() =>
                          setPicked(
                            on
                              ? chosenOffers.filter((x) => x.id !== o.id).map((x) => x.id)
                              : [...chosenOffers.map((x) => x.id), o.id],
                          )
                        }
                      />{' '}
                      {o.company}
                    </label>
                  )
                })}
              </div>
            )}
            {chosenOffers.length ? (
              <RadarCompare
                offers={chosenOffers}
                criteria={criteria}
                busy={busy}
                updateWeight={(c, weight) =>
                  run(async () => {
                    await api('offer_criteria/' + c.id, 'PATCH', { weight })
                    await load()
                  })
                }
                updateScore={(job, name, score) =>
                  run(async () => {
                    await api('job_applications/' + job.id, 'PATCH', { scores: { ...(job.scores || {}), [name]: score } })
                    await load()
                  })
                }
              />
            ) : (
              <small className="mt-3">{t("Move any application to the \"Offer\" stage to compare weighted scores here.", '暂无可对比的录用通知')}</small>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: Live A4 Dynamic Resume & Portfolio */}
      {view === 'resume' && (
        <div className="grid grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
          <section className="gap-3">
            <h2>{t('Resume Controls', '简历定制控制')}</h2>
            <label className="text-xs text-[var(--muted)]">
              {t("Target Application", '目标岗位')}
              <select
                className="mt-1 w-full h-9 px-2 border border-[var(--line)] rounded-lg bg-white text-[var(--ink)]"
                value={currentJob?.id || ''}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.company} · {j.position}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary text-sm" onClick={() => setModal('jd')}>
              {t("AI Tailor Skills to JD", '智能匹配岗位技能')}
            </button>
            <button className="outlineBtn text-sm" onClick={exportPortfolio}>
              {t("Export Clean HTML Portfolio", '导出网页版简历')}
            </button>
            <button className="outlineBtn text-sm text-[var(--accent)]" onClick={() => window.print()}>
              {t("Print / Export A4 PDF", '打印或导出PDF')}
            </button>
          </section>

          <section className="preview max-w-[780px] w-full mx-auto">
            {profile && (
              <article id="cv">
                <h1 className="font-serif-formal">{profile.name}</h1>
                <div className="text-[#1D4ED8] font-medium">{currentJob?.position || t('3D Reconstruction & Spatial Intelligence Engineer', '三维重建与空间智能工程师')}</div>
                <small>{[profile.email, profile.phone].filter(Boolean).join(' · ')}</small>
                <div>
                  <h3 className="font-serif-formal">{t("Education", '教育经历')}</h3>
                  {(profile.education || []).map((e: Data, i: number) => (
                    <p key={i}>
                      <strong>{e.school}</strong> · {e.degree} ({e.start}–{e.end})
                    </p>
                  ))}
                </div>
                <div>
                  <h3 className="font-serif-formal">{t("Research & Engineering Projects", '科研与工程项目')}</h3>
                  {projects.map((p: Data, i: number) => (
                    <p key={i} className={i === 0 ? 'targeted mb-2' : 'mb-2'}>
                      <strong>{p.title}</strong> — {p.result}
                    </p>
                  ))}
                </div>
                {papers[0] && (
                  <div>
                    <h3 className="font-serif-formal">{t("Selected Publication", '代表论文')}</h3>
                    <p>
                      {papers[0].title} · {papers[0].venue} ({papers[0].year})
                    </p>
                  </div>
                )}
                <div>
                  <h3 className="font-serif-formal">{t("Technical Stack", '技术栈')}</h3>
                  <p>{skillsOrdered.join(' / ')}</p>
                </div>
                <div>
                  <h3 className="font-serif-formal">{t("Honors, Awards & Patents", '荣誉、奖项与专利')}</h3>
                  <p>{certs.map((c) => c.name).join(' · ')}</p>
                </div>
              </article>
            )}
          </section>
        </div>
      )}

      {(modal === 'add' || modal === 'edit') && (
        <Modal title={modal === 'edit' ? t('Edit Application', '编辑投递') : t('Add Application', '新增投递')} close={() => setModal('')}>
          <form
            className="stageForm"
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                const payload = {
                  company: String(draft.company || '').trim(),
                  position: String(draft.position || '').trim(),
                  stage: draft.stage || 'prepare',
                  salary: String(draft.salary || '').trim(),
                  date: draft.date || '',
                  friendId: Number(draft.friendId) || null,
                  resumeVersion: String(draft.resumeVersion || 'v3').trim(),
                }
                const saved = await api(
                  modal === 'edit' ? 'job_applications/' + draft.id : 'job_applications',
                  modal === 'edit' ? 'PATCH' : 'POST',
                  payload,
                )
                setModal('')
                await load()
                setSelected(saved.id)
                refresh?.()
              })
            }}
          >
            <label>
              {t("Company / Lab", '公司或实验室')}
              <input required autoFocus value={draft.company ?? ''} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
            </label>
            <label>
              {t("Role / Program", '岗位或项目')}
              <input value={draft.position ?? ''} onChange={(e) => setDraft({ ...draft, position: e.target.value })} />
            </label>
            <label>
              {t("Stage", '投递阶段')}
              <select value={draft.stage ?? 'prepare'} onChange={(e) => setDraft({ ...draft, stage: e.target.value })}>
                {Object.entries(stages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {t(v, stageNames[k])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Salary Range", '薪资范围')}
              <input value={draft.salary ?? ''} onChange={(e) => setDraft({ ...draft, salary: e.target.value })} placeholder={t("e.g. 30k\u201345k", '例如 30k–45k')} />
            </label>
            <label>
              {t("Referral Contact", '内推人')}
              <select value={draft.friendId ?? ''} onChange={(e) => setDraft({ ...draft, friendId: e.target.value })}>
                <option value="">{t("None", '无')}</option>
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {f.organization}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Resume Version", '简历版本')}
              <input value={draft.resumeVersion ?? 'v3'} onChange={(e) => setDraft({ ...draft, resumeVersion: e.target.value })} />
            </label>
            <button className="primary wide" disabled={busy}>
              {t("Save Application", '保存投递')}
            </button>
          </form>
        </Modal>
      )}

      {modal === 'jd' && currentJob && (
        <Modal title={t("Tailor Resume by JD", '按职位描述调整简历')} close={() => setModal('')}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                const res = await api<{ resume: string }>('ai/tailor-resume', 'POST', {
                  jobId: currentJob.id,
                  jd: tailorJd,
                })
                const skills = (res.resume.split('\n').at(-2) || '')
                  .split('/')
                  .map((s) => s.trim())
                  .filter(Boolean)
                setTailored(new Map(tailored).set(currentJob.id, { skills: skills.length ? skills : mySkills, focus: tailorJd }))
                setModal('')
              })
            }}
          >
            <textarea
              rows={6}
              required
              autoFocus
              value={tailorJd}
              onChange={(e) => setTailorJd(e.target.value)}
              placeholder={t("Paste the target job description to reorder your skills & highlights by relevance\u2026", '粘贴职位描述')}
              className="w-full p-3 border border-[var(--line)] rounded-xl text-sm"
            />
            <button className="primary" disabled={busy}>
              {busy ? t('Tailoring…', '调整中…') : t('Apply Tailored Order', '应用排序')}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
