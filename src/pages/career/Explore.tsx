import { Picker } from '../../design-system/fields'
import { Action, FieldInput, FieldArea } from '../../design-system/actions'
import { useState } from 'react'
import { Sparkles, Search, ExternalLink, CheckCircle2, Circle } from 'lucide-react'
import { api, failure, type Data } from '../../api'
import { useI18n } from '../../i18n'
const trackLabels: Record<string, string> = {
  'Track A · 3D Vision / 3DGS': 'A · 三维视觉与 3DGS',
  'Track A · 3D Vision, 3DGS & Low-Altitude Embodied Perception (Best Fit)': '三维视觉、3DGS 与低空具身感知',
  'Campus Algorithm TC: 350k–600k+ CNY (DJI / Huawei / Autonomous Driving)': '算法岗校招年薪参考 35万–60万元以上',
  'Senior Spring (Now – Jun 2027)': '大四下学期（至 2027 年 6 月）',
  'Open-source LiDAR-Guided 3DGS code with clean English README & demo video':
    '开源激光雷达引导的 3DGS 代码，附英文说明和演示视频',
  'Master modern C++17/20, CMake, and PCL / Open3D geometry internals': '掌握 C++17/20、CMake 和 PCL / Open3D 几何算法',
  'Secure a summer / pre-grad internship in 3D vision or UAV perception':
    '争取三维视觉或无人机感知方向的暑期或毕业前实习',
  'M.Eng. Year 1 (Sep 2027 – Jun 2028)': '研一（2027 年 9 月至 2028 年 6 月）',
  'Target 1 flagship venue (CVPR / ICRA / IROS / ISPRS) on dynamic 3DGS or low-altitude embodied perception':
    '围绕动态 3DGS 或低空具身感知，向 CVPR、ICRA、IROS 或 ISPRS 投稿一篇',
  'Build end-to-end engineering proficiency in ROS2, CUDA kernels, and multi-sensor calibration':
    '完成 ROS2、CUDA 内核开发与多传感器标定的综合实践',
  'M.Eng. Year 2 & Campus Recruiting (2028–2029)': '研二与校招（2028–2029 年）',
  'Convert a summer internship at DJI, Huawei IAS, XPeng, or Meituan UAV into a full-time return offer':
    '争取在大疆、华为智能汽车、小鹏或美团无人机实习并转正',
  'Drill 50 classic 3D geometry & point-cloud coding problems to aim for SP / SSP offers':
    '练习 50 道三维几何与点云编程题，争取高薪录用',
  'Track B · AI Agent / LLM4GIS': 'B · 智能体与空间大模型',
  'Track B · AI Agents, LLM4GIS & 3D Digital Twin Architecture': '智能体、空间大模型与三维数字孪生架构',
  'Campus Engineering TC: 260k–450k CNY (Amap / Baidu Maps / ByteDance / SuperMap)': '工程岗校招年薪参考 26万–45万元',
  'Build a public open-source MCP Agent benchmark showcase': '打造开源的 MCP 智能体评测示例',
  'Strengthen TypeScript, React/Vue3, and CesiumJS 3D Tiles streaming optimization':
    '强化 TypeScript、React/Vue3 和 CesiumJS 三维瓦片加载优化能力',
  'M.Eng. Years 1–2 (2027 – 2028)': '研一至研二（2027–2028 年）',
  'Deepen agent evaluation harnesses, spatial RAG retrieval, and domain model fine-tuning':
    '深入学习智能体评测、空间检索增强生成与领域模型微调',
  'Land an engineering internship at a leading mapping or AI-application product team':
    '争取进入地图或 AI 应用团队实习',
  'Graduation Recruiting (Fall 2029)': '秋招（2029 年秋季）',
  'Apply across AI Application Engineering, 3D Visualization, and Spatial Intelligence Architect roles':
    '投递 AI 应用开发、三维可视化和空间智能架构岗位',
  'Track C · Ph.D. / Research Institutes': 'C · 读博与科研院所',
  'Track C · Ph.D. Track or National Geospatial Research Institutes (Steady WLB)': '博士深造或地理信息科研院所',
  'Institutes / State Enterprises: 180k–320k CNY (High stability, GBA / Chongqing friendly)':
    '科研院所及国企年薪参考 18万–32万元',
  'Senior Spring – M.Eng. Year 1': '大四下学期至研一',
  'Maintain strong GPA and academic writing while expanding 3DGS + remote sensing publications':
    '保持成绩，提升学术写作能力，发表 3DGS 与遥感方向论文',
  'Nurture faculty & industry mentor connections regularly via Network Map': '定期联系导师和行业前辈',
  'M.Eng. Year 2 Decision Gate': '研二方向选择',
  'If top-tier papers land and research excites you → apply for Ph.D. programs (HK / overseas / top domestic labs)':
    '若论文成果突出且有科研兴趣，申请香港、海外或国内重点实验室的博士项目',
  'If prioritizing early career & WLB → target GBA or Chengdu–Chongqing premier surveying institutes':
    '若倾向就业和生活平衡，关注大湾区或成渝地区的测绘院所',
}
const CAREER_TRACKS = [
  {
    id: '3d-embodied',
    short: 'Track A · 3D Vision / 3DGS',
    name: 'Track A · 3D Vision, 3DGS & Low-Altitude Embodied Perception (Best Fit)',
    tagline: 'Focused on 3D reconstruction, point-cloud perception, and embodied intelligence algorithm roles.',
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
        items: ['Apply across AI Application Engineering, 3D Visualization, and Spatial Intelligence Architect roles'],
      },
    ],
  },
  {
    id: 'stable-research',
    short: 'Track C · Ph.D. / Research Institutes',
    name: 'Track C · Ph.D. Track or National Geospatial Research Institutes (Steady WLB)',
    tagline:
      'Balances academic influence and long-term stability, backed by Zondy Group & Guangdong Forestry Institute field experience.',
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
  {
    name: 'Nowcoder Campus',
    buildUrl: (kw: string) => `https://www.nowcoder.com/jobs/school/jobs?search=${encodeURIComponent(kw)}`,
  },
  {
    name: 'Boss Zhipin',
    buildUrl: (kw: string) => `https://www.zhipin.com/web/geek/job?query=${encodeURIComponent(kw)}`,
  },
  {
    name: 'Shixiseng',
    buildUrl: (kw: string) => `https://www.shixiseng.com/interns?keyword=${encodeURIComponent(kw)}`,
  },
  { name: 'Liepin', buildUrl: (kw: string) => `https://www.liepin.com/zhaopin/?key=${encodeURIComponent(kw)}` },
  {
    name: 'OfferShow TC',
    buildUrl: (kw: string) => `https://www.offershow.cn/search?keyword=${encodeURIComponent(kw)}`,
  },
]

export default function Explore({
  profile,
  setProfile,
  onCreate,
}: {
  profile: Data
  setProfile: (p: Data) => void
  onCreate: (job: Data) => void
}) {
  const [tool, choose] = useState('companies')
  const [busy, setBusy] = useState(false)
  const { t } = useI18n()
  const localize = (value: string) => t(value, trackLabels[value] ?? value)
  const [trackId, setTrackId] = useState('3d-embodied')
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('grados-career-checks') || '{}')
    } catch {
      return {}
    }
  })

  const [prefCity, setPrefCity] = useState(
    t('Shenzhen / Guangzhou / Chongqing / Shanghai', '深圳 / 广州 / 重庆 / 上海'),
  )
  const [prefGoal, setPrefGoal] = useState('Technical Growth First')
  const [recResult, setRecResult] = useState<{ summary: string; companies: Data[] } | null>(null)
  const [jdUrl, setJdUrl] = useState('')
  const [jdRaw, setJdRaw] = useState('')
  const [jdKeyword, setJdKeyword] = useState(t('3DGS 3D Reconstruction Algorithm Intern', '3DGS 三维重建算法实习'))
  const [jdAnalysis, setJdAnalysis] = useState<Data | null>(null)
  const [newSkill, setNewSkill] = useState('')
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
    if (!jdUrl.trim() && !jdRaw.trim())
      return alert(t('Please enter a public job posting URL or paste the JD text.', '请输入岗位链接或职位描述'))
    await run(async () => {
      const res = await api<Data>('jobs/fetch-jd', 'POST', { url: jdUrl.trim(), rawText: jdRaw.trim() })
      setJdAnalysis(res)
    })
  }

  async function addSkillToProfile() {
    const s = newSkill.trim()
    if (!s || !profile) return
    const nextSkills = Array.from(new Set([...(profile.skills || []), s]))

    await run(async () => {
      const updated = await api('profile', 'PUT', { skills: nextSkills })
      setProfile(updated)
      setNewSkill('')
    })
  }

  const currentTrack = CAREER_TRACKS.find((track) => track.id === trackId) ?? CAREER_TRACKS[0]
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
      items: mySkills.filter(
        (s) =>
          !/3DGS|NeRF|Open3D|PCL|OpenCV|PyTorch|SLAM|LiDAR|CloudCompare|ArcGIS|QGIS|ENVI|Cesium|GIS|PostGIS/i.test(s),
      ),
    },
  ]

  return (
    <div className="career-explore">
      <div className="career-tools" aria-busy={busy}>
        {[
          ['companies', t('Find companies', '找公司')],
          ['jd', t('Analyze job', '分析岗位')],
          ['plan', t('Career paths', '职业路线')],
          ['skills', t('Skills', '我的技能')],
        ].map(([key, title]) => (
          <Action key={key} disabled={busy} aria-pressed={tool === key} onClick={() => choose(key)}>
            {title}
          </Action>
        ))}
      </div>
      {tool === 'companies' && (
        <section className="gap-4" inert={busy}>
          <div>
            <h2 className="inline-flex items-center gap-2">
              <Sparkles className="!w-4.5 !h-4.5 text-[var(--accent)]" />
              {t('Find companies by career path', '根据方向推荐公司')}
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <label>
              {t('Target Track', '求职方向')}
              <Picker aria-label="方向"
                className="mt-1 w-full h-9 px-2 border border-[var(--line)] rounded-lg bg-white"
                value={trackId}
                onChange={(e) => {
                  setTrackId(e.target.value)
                  setRecResult(null)
                }}
              >
                <option value="3d-embodied">{t('3D Vision / 3DGS / Embodied', '三维视觉与具身智能')}</option>
                <option value="llm-gis">{t('LLM4GIS / AI Agent / WebGIS', '空间大模型与智能体')}</option>
                <option value="stable-research">{t('Ph.D. / Research Institutes', '读博与科研院所')}</option>
              </Picker>
            </label>
            <label>
              {t('Preferred Cities', '意向城市')}
              <FieldInput
                value={prefCity}
                onChange={(e) => {
                  setPrefCity(e.target.value)
                  setRecResult(null)
                }}
                className="mt-1 w-full h-9 px-2.5 border border-[var(--line)] rounded-lg bg-white"
              />
            </label>
            <label>
              {t('Top Priority', '首要考虑')}
              <Picker aria-label="目标"
                className="mt-1 w-full h-9 px-2 border border-[var(--line)] rounded-lg bg-white"
                value={prefGoal}
                onChange={(e) => {
                  setPrefGoal(e.target.value)
                  setRecResult(null)
                }}
              >
                <option value="Technical Growth First">{t('Technical Growth First', '技术成长')}</option>
                <option value="Max Compensation First">{t('Max Compensation First', '薪资待遇')}</option>
                <option value="Work-Life Balance First">{t('Work-Life Balance First', '工作与生活平衡')}</option>
              </Picker>
            </label>
          </div>
          <Action
            className="primary justify-center inline-flex items-center gap-1.5 text-sm"
            disabled={busy}
            onClick={generateCompanyRecs}
          >
            <Sparkles className="!w-4 !h-4" />
            {busy
              ? t('Analyzing your profile & matching employers…', '匹配中…')
              : t('Generate Tailored Company Shortlist', '推荐公司')}
          </Action>

          {recResult && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[#BFDBFE] text-xs leading-relaxed text-[#1E3A8A]">
                {recResult.summary}
              </div>
              {recResult.companies.map((c) => (
                <div
                  key={c.company}
                  className="p-4 rounded-xl border border-[var(--line)] bg-white/80 hover:bg-white space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-serif-formal font-bold text-[15px] text-[var(--ink)]">{c.company}</div>
                      <div className="text-xs text-[var(--accent)] font-medium">{c.role}</div>
                    </div>
                    <span className="pill-blue tabular-nums">
                      {c.match}
                      {t('% Fit', '%匹配')}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">{c.reason}</p>
                  <div className="text-xs text-[var(--ink)]">
                    <strong>{t('Interview Focus:', '面试重点')} </strong>
                    {c.focus}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Action
                      className="outlineBtn !py-1 !px-2.5 text-xs text-[var(--accent)] font-semibold"

                      onClick={() => onCreate({ company: c.company, position: c.role })}
                    >
                      {t('+ Add to Pipeline', '加入投递')}
                    </Action>
                    <Action
                      className="outlineBtn !py-1 !px-2.5 text-xs inline-flex items-center gap-1"
                      onClick={() => {
                        setJdKeyword(c.searchKeyword || c.company)
                        const url = JOB_PLATFORMS[0].buildUrl(c.searchKeyword || c.company)
                        if (window.gradosWindow?.openExternal) void window.gradosWindow.openExternal(url)
                        else window.open(url, '_blank', 'noopener,noreferrer')
                      }}
                    >
                      {t('Search Open JDs', '搜索在招岗位')} <ExternalLink className="!w-3 h-3" />
                    </Action>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {tool === 'jd' && (
        <section className="gap-4" inert={busy}>
          <div>
            <h2 className="inline-flex items-center gap-2">
              <Search className="!w-4.5 !h-4.5 text-[var(--accent)]" />
              {t('Dynamic JD Fetcher & Skill Diagnostics', '岗位匹配分析')}
            </h2>
          </div>

          <div className="p-3.5 rounded-xl bg-white/70 border border-[var(--line)] space-y-2">
            <div className="flex items-center gap-2">
              <FieldInput
                value={jdKeyword}
                onChange={(e) => setJdKeyword(e.target.value)}
                placeholder={t('Role keyword (e.g. 3DGS / GIS Agent)', '岗位关键词')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-[var(--line)] rounded-lg bg-white"
              />
              <small>{t('Quick Portals', '招聘平台')}</small>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {JOB_PLATFORMS.map((pf) => (
                <Action
                  key={pf.name}
                  className="text-xs px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] inline-flex items-center gap-1 font-medium"
                  onClick={() => {
                    const url = pf.buildUrl(jdKeyword)
                    if (window.gradosWindow?.openExternal) void window.gradosWindow.openExternal(url)
                    else window.open(url, '_blank', 'noopener,noreferrer')
                  }}
                >
                  {t(
                    pf.name,
                    (
                      {
                        'Nowcoder Campus': '牛客校招',
                        'Boss Zhipin': 'BOSS直聘',
                        Shixiseng: '实习僧',
                        Liepin: '猎聘',
                      } as Record<string, string>
                    )[pf.name] ?? pf.name,
                  )}{' '}
                  <ExternalLink className="!w-3 h-3" />
                </Action>
              ))}
            </div>
          </div>

          <label className="text-xs text-[var(--muted)]">
            {t('Public Job Posting URL (official careers pages & open boards)', '公开岗位链接')}
            <FieldInput
              value={jdUrl}
              onChange={(e) => {
                setJdUrl(e.target.value)
                setJdAnalysis(null)
              }}
              placeholder="https://..."
              className="mt-1 w-full px-3 py-2 text-sm border border-[var(--line)] rounded-lg bg-white"
            />
          </label>

          <label className="text-xs text-[var(--muted)]">
            {t(
              'Or Paste Job Description Text Directly (instant analysis if a portal requires login)',
              '或粘贴职位描述',
            )}
            <FieldArea
              rows={5}
              value={jdRaw}
              onChange={(e) => {
                setJdRaw(e.target.value)
                setJdAnalysis(null)
              }}
              placeholder={t(
                'Paste responsibilities & requirements (e.g. C++, Python, PyTorch, 3DGS/NeRF, PCL/Open3D\u2026)',
                '岗位职责和任职要求',
              )}
              className="mt-1 w-full p-3 text-xs leading-relaxed border border-[var(--line)] rounded-xl bg-white/80 focus:bg-white focus:border-[var(--accent)] outline-none"
            />
          </label>

          <Action
            className="primary justify-center inline-flex items-center gap-1.5 text-sm"
            disabled={busy}
            onClick={analyzeJd}
          >
            <Search className="!w-4 !h-4" />
            {busy
              ? t('Fetching & analyzing skill match…', '分析中…')
              : t('Fetch / Analyze JD & Score Fit', '分析岗位匹配度')}
          </Action>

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
                      <small>
                        {t('Estimated Comp:', '预计薪资')} {jdAnalysis.salary}
                      </small>
                    </div>
                    <span className="pill-blue tabular-nums text-sm">
                      {jdAnalysis.matchScore}
                      {t('% Match', '%匹配')}
                    </span>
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
                        {t('Gap:', '待补技能')} {s}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Action
                      className="primary !py-1.5 !px-3 text-xs"

                      onClick={() =>
                        onCreate({
                          company: jdAnalysis.company,
                          position: jdAnalysis.position,
                          salary: jdAnalysis.salary,
                          jdText: jdAnalysis.jdText || jdRaw,
                          jdUrl: jdAnalysis.url || jdUrl,
                        })
                      }
                    >
                      {t('Review and add', '确认并添加岗位')}
                    </Action>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {tool === 'plan' && (
        <section inert={busy}>
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <h2>{t('Preset Multi-Track Career Roadmaps', '职业路线')}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {CAREER_TRACKS.map((t) => (
                <Action
                  key={t.id}
                  onClick={() => {
                    setTrackId(t.id)
                    setRecResult(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${trackId === t.id ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'bg-white border-[var(--line)] text-[var(--muted)]'}`}
                >
                  {localize(t.short)}
                </Action>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/75 border border-[#DCE7F7] mb-4 flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-serif-formal font-bold text-[16px] text-[#1E3A8A]">
                {localize(currentTrack.name)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            {currentTrack.milestones.map((m) => (
              <div
                key={m.phase}
                className="p-4 rounded-xl border border-[var(--line)] bg-white/80 flex flex-col gap-2.5"
              >
                <div className="font-serif-formal font-bold text-sm text-[var(--accent)] pb-2 border-b border-[var(--line)]">
                  {localize(m.phase)}
                </div>
                {m.items.map((step) => {
                  const key = `${currentTrack.id}:${step}`
                  const done = !!checkedSteps[key]
                  return (
                    <Action
                      key={step}
                      onClick={() => toggleStep(key)}
                      className="flex items-start gap-2 text-left text-xs leading-relaxed p-1.5 rounded-lg hover:bg-[var(--canvas)]"
                    >
                      {done ? (
                        <CheckCircle2 className="!w-4 !h-4 text-[var(--accent)] mt-0.5 flex-none" />
                      ) : (
                        <Circle className="!w-4 !h-4 text-[#94A3B8] mt-0.5 flex-none" />
                      )}
                      <span className={done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'}>
                        {localize(step)}
                      </span>
                    </Action>
                  )
                })}
              </div>
            ))}
          </div>
        </section>
      )}
      {tool === 'skills' && (
        <section inert={busy}>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <div>
              <h2>{t('Tech Stack (Synced with Master Profile)', '我的技术栈（同步自个人档案）')}</h2>
            </div>
            <div className="flex gap-1.5">
              <FieldInput
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => !e.nativeEvent.isComposing && e.key === 'Enter' && void addSkillToProfile()}
                placeholder={t('Add skill e.g. ROS2 / CUDA\u2026', '新增技能')}
                className="px-2.5 py-1 text-xs border border-[var(--line)] rounded-lg bg-[var(--canvas)] focus:bg-white focus:border-[var(--accent)] outline-none w-44"
              />
              <Action
                className="outlineBtn !py-1 !px-2.5 text-xs text-[var(--accent)] font-semibold"
                onClick={addSkillToProfile}
              >
                {t('+ Add', '添加')}
              </Action>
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
                  {!b.items.length && <small>{t('None yet', '暂无')}</small>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
