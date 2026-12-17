import { lazy, Suspense, useEffect, useState } from 'react'
import {
  House,
  FolderKanban,
  Feather,
  FolderClosed,
  MapPin,
  Book,
  Wallet,
  Compass,
  Search,
  Settings,
  Sparkles,
  Minus,
  Square,
  Copy,
  X,
  Plus,
  ChevronDown,
  ChevronRight,
  Lock,
  Cloud,
  Laptop,
  Menu,
} from 'lucide-react'
import {
  api,
  failure,
  getConnection,
  isNativeMobile,
  pages,
  probeServer,
  saveConnection,
  type ConnectionConfig,
  type Page,
  type Dashboard,
} from '../api'
import { useI18n } from '../i18n'
import CommandPalette from './CommandPalette'
import SettingsModal from './SettingsModal'
import AIAssistantSidebar from './AIAssistantSidebar'
import AuthGate from './AuthGate'
import Modal from './Modal'
import DashboardPage from '../pages/DashboardPage'
import VaultPage from '../pages/VaultPage'
import PapersPage from '../pages/PapersPage'

const ProjectsPage = lazy(() => import('../pages/ProjectsPage'))
const JournalPage = lazy(() => import('../pages/JournalPage'))
const FriendsMapPage = lazy(() => import('../pages/FriendsMapPage'))
const FinancePage = lazy(() => import('../pages/FinancePage'))
const CareerPage = lazy(() => import('../pages/CareerPage'))

const iconMap: Record<Page, any> = {
  home: House,
  projects: FolderKanban,
  journal: Feather,
  vault: FolderClosed,
  friends: MapPin,
  papers: Book,
  finance: Wallet,
  career: Compass,
}

const views = {
  projects: ProjectsPage,
  journal: JournalPage,
  vault: VaultPage,
  friends: FriendsMapPage,
  papers: PapersPage,
  finance: FinancePage,
  career: CareerPage,
}

export default function AppShell() {
  const { lang, t, pageLabel, syncFromServer } = useI18n()
  const [hash, route] = useState(location.hash)
  const [modal, open] = useState<'' | 'search' | 'settings'>('')
  const [settingsTab, setSettingsTab] = useState<'general' | 'appearance' | 'ai' | 'security' | 'data' | 'about'>('general')
  const [aiOpen, setAiOpen] = useState(false)
  const [projectsExpanded, setProjectsExpanded] = useState(false)
  const [financeExpanded, setFinanceExpanded] = useState(false)
  const [newProjOpen, setNewProjOpen] = useState(false)
  const [locked, setLocked] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [conn, setConn] = useState<ConnectionConfig>(() => getConnection())
  const [cloudHost, setCloudHost] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [data, set] = useState<Dashboard>()
  const [error, fail] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const win = typeof window !== 'undefined' ? window.gradosWindow : undefined

  const key = hash.slice(1).split('/')[0] as Page
  const page = pages.includes(key) ? key : 'home'
  const activeProjectId = page === 'projects' ? Number(hash.slice(1).split('/')[1]) || data?.activeProjects?.[0]?.id : 0
  const activeFinanceTab = page === 'finance' ? hash.slice(1).split('/')[1] || 'ledger' : ''

  useEffect(() => {
    if (page === 'finance') setFinanceExpanded(true)
  }, [page])

  function applyAppearance(d: Dashboard) {
    const app = (d as any).appearance
    if (!app) return
    document.documentElement.dataset.glass = app.glassMode || 'rich'
    document.documentElement.dataset.scale = app.fontScale || 'standard'
    if (app.accentColor) {
      document.documentElement.style.setProperty('--pine', app.accentColor)
      document.documentElement.style.setProperty('--pine-dark', app.accentColor)
    }
    if (app.language) syncFromServer(app.language)
  }

  function refresh() {
    const current = getConnection()
    setConn(current)
    if (current.mode === 'cloud' && !current.token) {
      setLocked(true)
      setAuthChecked(true)
      return
    }
    api<Dashboard>('dashboard')
      .then((d) => {
        set(d)
        applyAppearance(d)
        if (!authChecked) {
          setAuthChecked(true)
          if (current.mode === 'local' && (d as any).auth?.requireSignIn) setLocked(true)
        }
        fail(false)
      })
      .catch(() => {
        if (getConnection().mode === 'cloud' && !getConnection().token) {
          setLocked(true)
        } else {
          fail(true)
        }
      })
  }

  useEffect(() => {
    if (win) {
      document.documentElement.classList.add('is-desktop')
      win.isMaximized?.().then((m) => {
        setMaximized(m)
        document.documentElement.classList.toggle('is-maximized', m)
      })
      const off = win.onMaximizeChange?.((m) => {
        setMaximized(m)
        document.documentElement.classList.toggle('is-maximized', m)
      })
      return () => off?.()
    }
  }, [win])

  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) open('search')
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'c')) {
        e.preventDefault()
        setAiOpen((v) => !v)
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        setSettingsTab('general')
        open('settings')
      }
    }
    function change() {
      route(location.hash)
      open('')
      setMobileNavOpen(false)
    }
    function onAuthExpired() {
      setConn(getConnection())
      set(undefined)
      setLocked(true)
    }
    function onConnectionChanged() {
      const next = getConnection()
      setConn(next)
      if (next.mode === 'cloud' && !next.token) {
        set(undefined)
        setLocked(true)
      } else {
        setLocked(false)
        refresh()
      }
    }

    // Auto-detect if this frontend is directly hosted on a cloud server
    if (!isNativeMobile()) {
      probeServer('').then((info) => {
        if (info.ok && info.mode === 'cloud') {
          setCloudHost(true)
          const cur = getConnection()
          if (cur.mode !== 'cloud') {
            saveConnection({ mode: 'cloud', serverUrl: '' })
          }
          if (!getConnection().token) {
            setLocked(true)
            setAuthChecked(true)
            return
          }
        }
        refresh()
      })
    } else {
      refresh()
    }

    const timer = setInterval(refresh, 30000)
    window.addEventListener('keydown', keys)
    window.addEventListener('hashchange', change)
    window.addEventListener('atrium:auth-expired', onAuthExpired)
    window.addEventListener('atrium:connection-changed', onConnectionChanged)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('atrium:auth-expired', onAuthExpired)
      window.removeEventListener('atrium:connection-changed', onConnectionChanged)
    }
  }, [])

  const View = page === 'home' ? null : views[page]
  const sidebarProjects = (data?.activeProjects ?? []).slice(0, 8)
  const displayName = (conn.mode === 'cloud' && conn.user?.name) || data?.userName || 'Atrium User'
  const displayEmail =
    (conn.mode === 'cloud' && conn.user?.email) || (data as any)?.auth?.email || t('Local Workspace', '本地工作台')
  const initials = displayName.slice(0, 2).toUpperCase()

  return (
    <div className={`app-shell ${mobileNavOpen ? 'mobile-nav-open' : ''}`}>
      {mobileNavOpen && <div className="mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)} />}
      <aside>
        <div className="brand-row">
          <img src="/icon.png" alt="Atrium" className="brand-badge" />
          <strong>Atrium</strong>
        </div>
        <nav>
          {pages
            .filter((p) => {
              if (p === 'home') return true
              const enabled: string[] = (data as any)?.enabledModules || []
              return !enabled.length || enabled.includes(p)
            })
            .map((p) => {
            const Icon = iconMap[p]
            if (p === 'projects') {
              return (
                <div key={p}>
                  <div className="nav-proj-wrap">
                    <button
                      type="button"
                      className="nav-row-btn"
                      aria-current={page === 'projects' ? 'page' : undefined}
                      onClick={() => {
                        setProjectsExpanded((v) => !v)
                        if (page !== 'projects') location.hash = '#projects'
                      }}
                    >
                      <Icon />
                      <span className="flex-1 truncate">{pageLabel(p)}</span>
                      {projectsExpanded ? (
                        <ChevronDown className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      ) : (
                        <ChevronRight className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="nav-plus"
                      title={t('New Project or Study Track', '新建项目或学习方向')}
                      aria-label={t('New Project', '新建项目')}
                      onClick={(e) => {
                        e.stopPropagation()
                        setNewProjOpen(true)
                      }}
                    >
                      <Plus className="!w-4 !h-4" />
                    </button>
                  </div>
                  {projectsExpanded && (
                    <div className="nav-proj-sub">
                      {sidebarProjects.map((proj) => (
                        <a
                          key={proj.id}
                          href={'#projects/' + proj.id}
                          className={`nav-proj-item ${activeProjectId === proj.id ? 'active' : ''}`}
                          title={proj.title}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] flex-none" />
                          <span>{proj.title}</span>
                        </a>
                      ))}
                      {!sidebarProjects.length && (
                        <small className="px-2 py-1">{t('Click + to create a project', '点击右侧 + 创建项目')}</small>
                      )}
                    </div>
                  )}
                </div>
              )
            }
            if (p === 'finance') {
              const financeSub = [
                ['ledger', t('Bills', '账单')],
                ['assets', t('Assets', '资产')],
                ['budget', t('Budget', '预算')],
                ['claims', t('Claims', '报销与AA')],
                ['analytics', t('Analysis', '分析')],
                ['settings', t('Settings', '设置')],
              ] as const
              return (
                <div key={p}>
                  <div className="nav-proj-wrap">
                    <button
                      type="button"
                      className="nav-row-btn"
                      aria-current={page === 'finance' ? 'page' : undefined}
                      onClick={() => {
                        setFinanceExpanded((v) => !v)
                        if (page !== 'finance') location.hash = '#finance/ledger'
                      }}
                    >
                      <Icon />
                      <span className="flex-1 truncate">{pageLabel(p)}</span>
                      {financeExpanded ? (
                        <ChevronDown className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      ) : (
                        <ChevronRight className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      )}
                    </button>
                  </div>
                  {financeExpanded && (
                    <div className="nav-proj-sub">
                      {financeSub.map(([subKey, label]) => (
                        <a
                          key={subKey}
                          href={'#finance/' + subKey}
                          className={`nav-proj-item ${activeFinanceTab === subKey ? 'active' : ''}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] flex-none opacity-70" />
                          <span>{label}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            }
            return (
              <a key={p} href={'#' + p} aria-current={page === p ? 'page' : undefined}>
                <Icon />
                <span>{pageLabel(p)}</span>
              </a>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="user-chip"
            onClick={() => {
              setSettingsTab('general')
              open('settings')
            }}
          >
            <span className="user-avatar">{initials}</span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--ink)] truncate">{displayName}</div>
              <small className="block truncate text-[11px]">{displayEmail}</small>
            </div>
            <Settings className="!w-3.5 !h-3.5 text-[var(--muted)]" />
          </button>
        </div>
      </aside>

      <div className="app-body">
        <header onDoubleClick={() => win?.toggleMaximize()}>
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={t('Menu', '菜单')}
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            <Menu className="!w-5 !h-5" />
          </button>
          <button className="search" onClick={() => open('search')}>
            <Search />
            <span>{t('Search projects, notes, library, or ask AI…', '搜索项目、小记、论文，或向 AI 提问…')}</span>
            <kbd>Ctrl+K</kbd>
          </button>
          <button
            type="button"
            className="conn-pill"
            title={t('Account & Cloud Sync Settings', '账号与云端互通设置')}
            onClick={() => {
              setSettingsTab('security')
              open('settings')
            }}
          >
            {conn.mode === 'cloud' ? <Cloud className="!w-3.5 !h-3.5 text-[#2563EB]" /> : <Laptop className="!w-3.5 !h-3.5 text-[var(--muted)]" />}
            <span>
              {error
                ? t('Offline', '未连接')
                : conn.mode === 'cloud'
                  ? t('Cloud Synced', '云端已同步')
                  : data
                    ? t('Synced Locally', '本地已同步')
                    : t('Connecting…', '连接中…')}
            </span>
          </button>
          <button
            className="ai-toggle"
            aria-pressed={aiOpen}
            title={t('Toggle AI Assistant (Ctrl+Shift+A)', '打开/收起 AI 助手 (Ctrl+Shift+A)')}
            onClick={() => setAiOpen((v) => !v)}
          >
            <Sparkles className="!w-4 !h-4" />
            <span>{t('AI Assistant', 'AI 助手')}</span>
          </button>
          <button aria-label={t('Lock workspace', '锁定工作台')} title={t('Lock / Sign Out', '锁定工作台')} onClick={() => setLocked(true)}>
            <Lock className="!w-4 !h-4" />
          </button>
          <button
            aria-label={t('Settings', '系统设置')}
            title={t('Settings (Ctrl+,)', '系统设置 (Ctrl+,)')}
            onClick={() => {
              setSettingsTab('general')
              open('settings')
            }}
          >
            <Settings />
          </button>
          {win && (
            <div className="win-controls">
              <button type="button" className="win-btn no-lift" aria-label={t('Minimize', '最小化')} onClick={() => win.minimize()}>
                <Minus className="!w-4 !h-4" />
              </button>
              <button
                type="button"
                className="win-btn no-lift"
                aria-label={maximized ? t('Restore', '还原窗口') : t('Maximize', '最大化')}
                onClick={() => win.toggleMaximize()}
              >
                {maximized ? <Copy className="!w-3.5 !h-3.5" /> : <Square className="!w-3.5 !h-3.5" />}
              </button>
              <button type="button" className="win-btn win-close no-lift" aria-label={t('Close', '关闭')} onClick={() => win.close()}>
                <X className="!w-4 !h-4" />
              </button>
            </div>
          )}
        </header>

        <div className="workspace-row">
          <main key={hash} className={!View?'overview':''}>
            {error && (
              <button onClick={refresh}>
                {t('Local service unreachable — click to retry', '本地服务未响应，点击重试')}
              </button>
            )}
            {View ? (
              <Suspense fallback={<div role="status" className="route-loading" aria-label={t('Loading','加载中')}/>}>
                <View key={hash} refresh={refresh} />
              </Suspense>
            ) : (
              data && <DashboardPage key={data.today} data={data} refresh={refresh} onOpenAssistant={() => setAiOpen(true)} />
            )}
          </main>
          <AIAssistantSidebar
            open={aiOpen}
            close={() => setAiOpen(false)}
            aiConfig={(data as any)?.aiConfig}
            onOpenSettings={() => {
              setSettingsTab('ai')
              open('settings')
            }}
          />
        </div>
      </div>

      {modal === 'search' && <CommandPalette close={() => open('')} refresh={refresh} />}
      {modal === 'settings' && (
        <SettingsModal
          initialTab={settingsTab}
          close={() => open('')}
          refresh={refresh}
          onLockNow={() => setLocked(true)}
        />
      )}
      {locked && (
        <AuthGate
          userName={displayName}
          email={displayEmail}
          hasPasscode={Boolean((data as any)?.auth?.hasPasscode)}
          cloudHost={cloudHost}
          onUnlock={() => {
            setLocked(false)
            setConn(getConnection())
            refresh()
          }}
        />
      )}
      <nav className="mobile-tabbar" aria-label={t('Mobile Navigation', '移动端导航')}>
        {(['home', 'finance', 'papers', 'projects'] as Page[]).map((p) => {
          const Icon = iconMap[p]
          return (
            <a key={p} href={'#' + p} className={page === p ? 'active' : ''}>
              <Icon className="!w-5 !h-5" />
              <span>{pageLabel(p)}</span>
            </a>
          )
        })}
        <button
          type="button"
          className={modal === 'settings' ? 'active' : ''}
          onClick={() => {
            setSettingsTab('security')
            open('settings')
          }}
        >
          <Settings className="!w-5 !h-5" />
          <span>{t('Account', '我的')}</span>
        </button>
      </nav>
      {newProjOpen && (
        <Modal title={t('New Project / Study Track', '新建项目 / 学习方向')} close={() => setNewProjOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const title = String(fd.get('title') || '').trim()
              const category = String(fd.get('category') || 'Engineering')
              if (!title) return
              setBusy(true)
              try {
                const created = await api<{ id: number }>('projects', 'POST', {
                  title,
                  category,
                  status: category === 'Study Track' ? 'learning' : 'active',
                  progress: 0,
                  markdown:
                    lang === 'zh'
                      ? `# ${title}\n## 核心目标\n- 里程碑 1\n- 里程碑 2\n## 笔记与参考\n- 关键发现`
                      : `# ${title}\n## Core Objectives\n- Milestone 1\n- Milestone 2\n## Notes & References\n- Key findings`,
                  nodeNotes: {},
                  nodePositions: {},
                })
                setNewProjOpen(false)
                setProjectsExpanded(true)
                refresh()
                location.hash = '#projects/' + created.id
              } catch (err) {
                failure(err)
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              {t('Project Title', '项目名称')}
              <input name="title" autoFocus required placeholder={t('e.g. Embodied SLAM Reproduction / Modern C++20', '例如：具身 SLAM 复现 / 现代 C++20 研读')} />
            </label>
            <label>
              {t('Category', '项目分类')}
              <select name="category" defaultValue="Research">
                <option value="Research">{t('Research', '科研课题')}</option>
                <option value="Engineering">{t('Engineering', '工程项目')}</option>
                <option value="Study Track">{t('Study Track', '学习专题')}</option>
                <option value="Internship">{t('Internship', '实习实践')}</option>
              </select>
            </label>
            <button className="primary" disabled={busy}>
              {t('Create & Open Mindmap', '创建并进入思维导图')}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
