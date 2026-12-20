import { Overlay } from '../design-system/fields'
import { Button } from '@heroui/react'
import { type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useI18n } from '../i18n'

export default function Modal({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  drawer?: boolean
}) {
  const { t } = useI18n()
  return (
    <Overlay title={title} close={close} className={drawer ? 'drawer' : ''}>
      <div className="sheet">
        <h2>
          {title}
          <Button isIconOnly size="sm" variant="ghost" onPress={close} aria-label={t('Close', '关闭')}>
            <X />
          </Button>
        </h2>
        {children}
      </div>
    </Overlay>
  )
}
