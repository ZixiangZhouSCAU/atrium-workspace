import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Page } from './api'

export type Lang = 'en' | 'zh'

const PAGE_LABELS: Record<Page, { en: string; zh: string }> = {
  home: { en: 'Dashboard', zh: '总览' },
  projects: { en: 'Projects', zh: '项目管理' },
  journal: { en: 'Journal', zh: '每日小记' },
  vault: { en: 'Vault', zh: '个人档案' },
  friends: { en: 'Network', zh: '人脉地图' },
  papers: { en: 'Library', zh: '论文研读' },
  finance: { en: 'Finance', zh: '财务账本' },
  career: { en: 'Career', zh: '求职规划' },
}

interface I18nCtx {
  lang: Lang
  setLang: (next: Lang) => void
  toggleLang: () => void
  t: (en: string, zh: string) => string
  pageLabel: (page: Page) => string
  syncFromServer: (serverLang?: string) => void
}

const Ctx = createContext<I18nCtx>({
  lang: 'zh',
  setLang: () => {},
  toggleLang: () => {},
  t: (_en, zh) => zh,
  pageLabel: (p) => PAGE_LABELS[p].zh,
  syncFromServer: () => {},
})

function readInitialLang(): Lang {
  try {
    return localStorage.getItem('atrium-lang') === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang)

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = lang === 'zh' ? 'Atrium — 个人数字工作台' : 'Atrium — Personal Workspace'
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem('atrium-lang', next)
    } catch {}
    api('settings', 'PATCH', { language: next }).catch(() => {})
  }, [])

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'zh' : 'en')
  }, [lang, setLang])

  const syncFromServer = useCallback((serverLang?: string) => {
    if (serverLang === 'en' || serverLang === 'zh') {
      setLangState((prev) => {
        if (prev === serverLang) return prev
        try {
          localStorage.setItem('atrium-lang', serverLang)
        } catch {}
        return serverLang
      })
    }
  }, [])

  const t = useCallback((en: string, zh: string) => (lang === 'zh' ? zh : en), [lang])
  const pageLabel = useCallback((p: Page) => PAGE_LABELS[p][lang], [lang])

  return (
    <Ctx.Provider value={{ lang, setLang, toggleLang, t, pageLabel, syncFromServer }}>
      {children}
    </Ctx.Provider>
  )
}

export function useI18n() {
  return useContext(Ctx)
}
