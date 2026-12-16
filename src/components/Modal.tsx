import { useEffect, useRef, type ReactNode } from 'react'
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
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={drawer ? 'drawer' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <h2>
          {title}
          <button onClick={close} aria-label={t('Close', '关闭')}>
            <X />
          </button>
        </h2>
        {children}
      </div>
    </dialog>
  )
}
