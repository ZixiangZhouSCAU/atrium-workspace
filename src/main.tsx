import { createRoot } from 'react-dom/client'
import { I18nProvider } from './i18n'
import AppShell from './components/AppShell'
import './index.css'
import './design-system/workspace.css'

createRoot(document.getElementById('root')!).render(
  <I18nProvider>
    <AppShell />
  </I18nProvider>,
)
