import { Button, Input, TextArea } from '@heroui/react'
import type { ComponentProps, AriaAttributes } from 'react'
import './actions.css'

type ActionProps = AriaAttributes & Pick<ComponentProps<'button'>,
  'id' | 'ref' | 'className' | 'disabled' | 'title' | 'type' | 'children' | 'style' | 'role' |
  'tabIndex' | 'onClick' | 'onDoubleClick' | 'onPointerDown' | 'onFocus' | 'onKeyDown'>

// Preserve form submission, listbox roles and pointer capture in the project map.
export function Action({ disabled, className, type, title, role, onPointerDown, onDoubleClick, onFocus, onKeyDown, onClick, ...props }: ActionProps) {
  return <Button {...props} onClick={onClick as ComponentProps<typeof Button>['onClick']} type={type ?? 'submit'} isDisabled={disabled}
    variant={className?.split(' ').includes('primary') ? 'primary' : 'ghost'}
    className={'workspace-action ' + (className || '')}
    render={dom => <button {...dom} title={title} role={role ?? dom.role}
      onFocus={e => { dom.onFocus?.(e); onFocus?.(e) }}
      onKeyDown={e => { dom.onKeyDown?.(e); onKeyDown?.(e) }}
      onDoubleClick={onDoubleClick}
      onPointerDown={e => { dom.onPointerDown?.(e); onPointerDown?.(e) }} />}
  />
}

export function FieldInput({className, ...props}: ComponentProps<'input'>) {
  return <Input {...props} className={'workspace-input ' + (className || '')} />
}

export function FieldArea({className, ...props}: ComponentProps<'textarea'>) {
  return <TextArea {...props} className={'workspace-input ' + (className || '')} />
}
