import { Button } from '@heroui/react'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import './controls.css'

type Segment<T> = { value: T; label: string; count?: number }

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: readonly Segment<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="atrium-segments">
      {options.map((option) => (
        <Button variant="ghost" size="sm"
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onPress={() => onChange(option.value)}
        >
          {option.label}
          {option.count != null && <span>{option.count}</span>}
        </Button>
      ))}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="atrium-empty">
      {Icon && <Icon aria-hidden size={28} strokeWidth={1.6} />}
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}
