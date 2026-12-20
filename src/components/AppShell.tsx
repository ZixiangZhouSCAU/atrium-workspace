import { Action } from '../design-system/actions'
import { Button } from '@heroui/react'
import KnowledgeHub from './KnowledgeHub'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  Network,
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
  Medal,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import {
  api,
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
import './shell-navigation.css'
import CommandPalette from './CommandPalette'
import SettingsModal from './SettingsModal'
import AIAssistantSidebar from './AIAssistantSidebar'
import AuthGate from './AuthGate'
import ProjectForm from '../pages/projects/ProjectForm'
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
  const { t, pageLabel, syncFromServer } = useI18n()
  const [hash, route] = useState(location.hash)
  const [modal, open] = useState<'' | 'search' | 'settings' | 'knowledge'>('')
  const [settingsTab, setSettingsTab] = useState<'general' | 'appearance' | 'ai' | 'security' | 'data' | 'about'>('general')
  const [aiOpen, setAiOpen] = useState(false)
  const [projectsExpanded, setProjectsExpanded] = useState(false)
  const [financeExpanded, setFinanceExpanded] = useState(false)
  const [newProjOpen, setNewProjOpen] = useState(false)
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    if (locked) {
      open('')
      setAiOpen(false)
      return
    }
    const showAssistant = () => setAiOpen(true)
    window.addEventListener('atrium:assistant', showAssistant)
    return () => window.removeEventListener('atrium:assistant', showAssistant)
  }, [locked])

  const [authChecked, setAuthChecked] = useState(false)
  const [conn, setConn] = useState<ConnectionConfig>(() => getConnection())
  const [cloudHost, setCloudHost] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const closeMenu = useRef<HTMLButtonElement>(null)
  const menuTrigger = useRef<HTMLButtonElement | null>(null)
  const [data, set] = useState<Dashboard>()
  const [error, fail] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const win = typeof window !== 'undefined' ? window.gradosWindow : undefined

  const key = hash.slice(1).split('/')[0] as Page
  const page = pages.includes(key) ? key : 'home'
  const activeProjectId = page === 'projects' ? Number(hash.slice(1).split('/')[1]) || 0 : 0
  const activeFinanceTab = page === 'finance' ? hash.slice(1).split('/')[1] || 'ledger' : ''

  useEffect(() => {
    if (page === 'finance') setFinanceExpanded(true)
  }, [page])

  useEffect(() => {
    if (!mobileNavOpen) return
    const mobile = window.matchMedia('(max-width: 768px)')
    const dismiss = () => setMobileNavOpen(false)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    closeMenu.current?.focus()
    mobile.addEventListener('change', dismiss)
    window.addEventListener('keydown', escape)
    return () => {
      mobile.removeEventListener('change', dismiss)
      window.removeEventListener('keydown', escape)
      menuTrigger.current?.focus({ preventScroll: true })
    }
  }, [mobileNavOpen])

  useEffect(() => {
    if (locked || modal || newProjOpen || aiOpen) setMobileNavOpen(false)
  }, [locked, modal, newProjOpen, aiOpen])

  function showMenu(trigger: HTMLButtonElement) {
    setCompact(false)
    menuTrigger.current = trigger
    setAiOpen(false)
    setMobileNavOpen(true)
  }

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
      if (e.isComposing || document.querySelector('.auth-overlay')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('.atrium-dialog')) open('search')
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

  const growth = hash === '#vault/growth'
  const growthLabel = t('Growth', '成长档案')
  const navLabel = t('Workspace navigation', '工作台导航')
  const toggleLabel = compact ? t('Expand sidebar', '展开侧栏') : t('Collapse sidebar', '收起侧栏')
  const enabled: string[] = (data as any)?.enabledModules || []
  const visiblePages = pages.filter(p => p === 'home' || !enabled.length || enabled.includes(p))
  const quickPages = (['home', 'finance', 'papers', 'projects'] as Page[]).filter(p => visiblePages.includes(p))
  const inMore = !quickPages.includes(page)
  const View = page === 'home' ? null : views[page]
  const sidebarProjects = (data?.activeProjects ?? []).slice(0, 8)
  const displayName = (conn.mode === 'cloud' && conn.user?.name) || data?.userName || 'Atrium User'
  const accountEmail =
    (conn.mode === 'cloud' && conn.user?.email) || (data as any)?.auth?.email || ''
  const displayEmail = accountEmail || t('Local Workspace', '本地工作台')
  const initials = displayName.slice(0, 2).toUpperCase()

  return (
    <div className={`app-shell ${mobileNavOpen ? 'mobile-nav-open' : ''}`}>
      {mobileNavOpen && <div className="mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)} />}
      <aside
        id="workspace-nav"
        data-compact={compact}
        role={mobileNavOpen ? 'dialog' : undefined}
        aria-modal={mobileNavOpen || undefined}
        aria-label={navLabel}
        inert={locked}
      >
        <div className="brand-row">
          <img src="/icon.png" alt="Atrium" className="brand-badge" />
          <strong>Atrium</strong>
          <Action className="rail-toggle" title={toggleLabel} aria-label={toggleLabel} onClick={() => setCompact(v => !v)}>
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Action>
          <Action ref={closeMenu} className="rail-close" aria-label={t('Close menu', '关闭菜单')} onClick={() => setMobileNavOpen(false)}>
            <X />
          </Action>
        </div>
        <Button variant="secondary" className="hub-entry" aria-label={t('Knowledge hub','知识中枢')}
          onPress={() => open('knowledge')}>
          <Network /><span>{t('Knowledge hub','知识中枢')}</span>
        </Button>
        <nav aria-label={navLabel} onClick={e => {
          if ((e.target as Element).closest('a')) setMobileNavOpen(false)
        }}>
          {visiblePages.map((p) => {
            const Icon = iconMap[p]
            if (p === 'projects') {
              return (
                <div key={p}>
                  <div className="nav-proj-wrap">
                    <Action
                      type="button"
                      className="nav-row-btn"
                      title={pageLabel(p)}
                      aria-label={pageLabel(p)}
                      aria-expanded={projectsExpanded && !compact}
                      aria-current={page === 'projects' ? 'page' : undefined}
                      onClick={() => {
                        setCompact(false)
                        setProjectsExpanded((v) => compact || !v)
                        if (hash !== '#projects') location.hash = '#projects'
                      }}
                    >
                      <Icon />
                      <span className="flex-1 truncate">{pageLabel(p)}</span>
                      {projectsExpanded ? (
                        <ChevronDown className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      ) : (
                        <ChevronRight className="!w-3.5 !h-3.5 text-[var(--muted)]" />
                      )}
                    </Action>
                    <Action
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
                    </Action>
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
                    <Action
                      type="button"
                      className="nav-row-btn"
                      title={pageLabel(p)}
                      aria-label={pageLabel(p)}
                      aria-expanded={financeExpanded && !compact}
                      aria-current={page === 'finance' ? 'page' : undefined}
                      onClick={() => {
                        setCompact(false)
                        setFinanceExpanded((v) => compact || !v)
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
                    </Action>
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
            if (p === 'vault') {
              return (
                <div key={p} className="vault-links">
                  <a href="#vault" title={pageLabel(p)} aria-label={pageLabel(p)} aria-current={page === p && !growth ? 'page' : undefined}>
                    <Icon /><span>{pageLabel(p)}</span>
                  </a>
                  <a href="#vault/growth" title={growthLabel} aria-label={growthLabel} aria-current={growth ? 'page' : undefined}>
                    <Medal /><span>{growthLabel}</span>
                  </a>
                </div>
              )
            }
            return (
              <a key={p} href={'#' + p} title={pageLabel(p)} aria-label={pageLabel(p)} aria-current={page === p ? 'page' : undefined}>
                <Icon />
                <span>{pageLabel(p)}</span>
              </a>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <Action
            className="user-chip"
            title={t('Settings', '系统设置')}
            aria-label={t('Settings', '系统设置') + ' · ' + displayName}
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
          </Action>
        </div>
      </aside>

      <div className="app-body" inert={mobileNavOpen || locked}>
        <header onDoubleClick={() => win?.toggleMaximize()}>
          <Action
            type="button"
            className="mobile-menu-btn"
            aria-label={t('Menu', '菜单')}
            aria-controls="workspace-nav"
            aria-expanded={mobileNavOpen}
            onClick={e => showMenu(e.currentTarget)}
          >
            <Menu className="!w-5 !h-5" />
          </Action>
          <Button variant="ghost" className="search" aria-label={t('Search', '搜索')} onPress={() => open('search')}>
            <Search />
            <span>{t('Search projects, notes, library, or ask AI…', '搜索项目、小记、论文，或向 AI 提问…')}</span>
            <span className="mobile-search-label">{t('Search', '搜索')}</span>
            <kbd>Ctrl+K</kbd>
          </Button>
          <Action
            type="button"
            aria-label={t('Account & sync', '账号与同步')}
            className="conn-pill" data-state={error ? 'offline' : conn.mode === 'cloud' ? 'cloud' : data ? 'local' : 'pending'}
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
          </Action>
          <Button variant="ghost"
            className="ai-toggle"
            aria-label={t('AI Assistant', 'AI 助手')}
            aria-pressed={aiOpen}
            aria-keyshortcuts="Control+Shift+A"
            onPress={() => setAiOpen((v) => !v)}
          >
            <Sparkles className="!w-4 !h-4" />
            <span>{t('AI Assistant', 'AI 助手')}</span>
          </Button>
          <Action aria-label={t('Lock workspace', '锁定工作台')} title={t('Lock / Sign Out', '锁定工作台')} onClick={() => setLocked(true)}>
            <Lock className="!w-4 !h-4" />
          </Action>
          <Action
            aria-label={t('Settings', '系统设置')}
            title={t('Settings (Ctrl+,)', '系统设置 (Ctrl+,)')}
            onClick={() => {
              setSettingsTab('general')
              open('settings')
            }}
          >
            <Settings />
          </Action>
          {win && (
            <div className="win-controls">
              <Action type="button" className="win-btn no-lift" aria-label={t('Minimize', '最小化')} onClick={() => win.minimize()}>
                <Minus className="!w-4 !h-4" />
              </Action>
              <Action
                type="button"
                className="win-btn no-lift"
                aria-label={maximized ? t('Restore', '还原窗口') : t('Maximize', '最大化')}
                onClick={() => win.toggleMaximize()}
              >
                {maximized ? <Copy className="!w-3.5 !h-3.5" /> : <Square className="!w-3.5 !h-3.5" />}
              </Action>
              <Action type="button" className="win-btn win-close no-lift" aria-label={t('Close', '关闭')} onClick={() => win.close()}>
                <X className="!w-4 !h-4" />
              </Action>
            </div>
          )}
        </header>

        <div className="workspace-row">
          <main key={hash} className={!View?'overview':''}>
            {error && (
              <Action onClick={refresh}>
                {t('Local service unreachable — click to retry', '本地服务未响应，点击重试')}
              </Action>
            )}
            {View ? (
              <Suspense fallback={<div role="status" className="route-loading" aria-label={t('Loading','加载中')}/>}>
                <View key={hash} refresh={refresh} />
              </Suspense>
            ) : (
              data && <DashboardPage key={data.today} data={data} refresh={refresh} onOpenAssistant={() => setAiOpen(true)} />
            )}
          </main>
          {!locked && <AIAssistantSidebar
            open={aiOpen}
            close={() => setAiOpen(false)}
            aiConfig={(data as any)?.aiConfig}
            onOpenSettings={() => {
              setSettingsTab('ai')
              open('settings')
            }}
          />}
        </div>
      </div>

      {modal === 'knowledge' && <KnowledgeHub close={() => open('')} />}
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
          email={accountEmail}
          hasPasscode={Boolean((data as any)?.auth?.hasPasscode)}
          cloudHost={cloudHost}
          onUnlock={() => {
            setLocked(false)
            setConn(getConnection())
            refresh()
          }}
        />
      )}
      <nav
        className="mobile-tabbar"
        inert={mobileNavOpen || locked}
        style={{ gridTemplateColumns: `repeat(${quickPages.length + 1}, minmax(0, 1fr))` }}
        aria-label={t('Mobile Navigation', '移动端导航')}
      >
        {quickPages.map((p) => {
          const Icon = iconMap[p]
          return (
            <a key={p} href={'#' + p} aria-current={page === p ? 'page' : undefined} className={page === p ? 'active' : ''}>
              <Icon className="!w-5 !h-5" />
              <span>{p === 'home' ? t('Home', '总览') : pageLabel(p)}</span>
            </a>
          )
        })}
        <Action
          type="button"
          className={inMore || mobileNavOpen ? 'active' : ''}
          aria-label={t('All modules', '全部模块')}
          aria-controls="workspace-nav"
          aria-expanded={mobileNavOpen}
          onClick={e => showMenu(e.currentTarget)}
        >
          <LayoutGrid className="!w-5 !h-5" />
          <span>{inMore ? (growth ? growthLabel : pageLabel(page)) : t('More', '更多')}</span>
        </Action>
      </nav>
      {newProjOpen && <ProjectForm close={()=>setNewProjOpen(false)} onSaved={created=>{
        setProjectsExpanded(true)
        refresh()
        location.hash='#projects/'+created.id
      }}/>}
    </div>
  )
}
