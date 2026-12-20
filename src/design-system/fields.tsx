import { ListBox, Modal, Select } from '@heroui/react'
import { Children, isValidElement, useState, type ReactNode } from 'react'
import './fields.css'

type Choice = { value: string; text: string; disabled?: boolean }
function choices(children: ReactNode, group = ''): Choice[] {
  return Children.toArray(children).flatMap((node) => {
    if (!isValidElement<{ children?: ReactNode; label?: string; value?: unknown; disabled?: boolean }>(node)) return []
    const { children: content, value, disabled, label } = node.props
    if (node.type !== 'option') return choices(content, label || group)
    const text = Children.toArray(content).join('')
    return [{ value: String(value ?? text), text: group ? group + ' · ' + text : text, disabled }]
  })
}

type PickerProps = {
  children: ReactNode
  value?: string | number
  defaultValue?: string | number
  name?: string
  disabled?: boolean
  required?: boolean
  className?: string
  title?: string
  'aria-label': string
  'data-stage'?: string
  onChange?: (event: { target: { value: string } }) => void
}

export function Picker({ children, value, defaultValue, name, disabled, required, className, title, onChange, ...attrs }: PickerProps) {
  const options = choices(children)
  const [local, setLocal] = useState(defaultValue)
  const selected = options.find((o) => o.value === String(value ?? local)) ?? options.find((o) => !o.disabled)
  // Empty strings are meaningful values in the data model, but not valid collection keys.
  const key = (v: string) => 'choice:' + v
  return (
    <Select
      {...attrs}
      className="atrium-picker"
      value={selected ? key(selected.value) : null}
      isDisabled={disabled || !options.length}
      isRequired={required}
      onChange={(id) => {
        if (id == null) return
        const next = String(id).slice('choice:'.length)
        setLocal(next)
        onChange?.({ target: { value: next } })
      }}
    >
      {name && selected && <input type="hidden" name={name} value={selected.value} disabled={disabled} />}
      <Select.Trigger className={'atrium-control ' + (className || '')} data-value={selected?.value}>
        <Select.Value><span title={title}>{selected?.text}</span></Select.Value>
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover className="atrium-options">
        <ListBox>
          {options.map((o) => (
            <ListBox.Item key={o.value} id={key(o.value)} data-value={o.value} textValue={o.text} isDisabled={o.disabled}>
              {o.text}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  )
}

export function Overlay({ title, close, className, children }: {
  title: string
  close: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) close() }} className="atrium-backdrop">
      <Modal.Container placement="center" className="atrium-container">
        <Modal.Dialog aria-label={title} className={'atrium-dialog ' + (className || '')}>
          {children}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}
