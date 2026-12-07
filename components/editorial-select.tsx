'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export function EditorialSelect({ label, value, options, onChange, compact = false }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [activeIndex, setActiveIndex] = useState(Math.max(0, options.findIndex((option) => option.value === value)))
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const close = (restoreFocus = false) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    setClosing(true)
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 150 : 260
    closeTimerRef.current = setTimeout(() => { setOpen(false); setClosing(false); closeTimerRef.current = null }, duration)
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus())
  }
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) close(true) }
    document.addEventListener('pointerdown', onPointerDown)
    optionRefs.current[activeIndex]?.focus()
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, activeIndex])
  const openAt = (index = options.findIndex((option) => option.value === value)) => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current); closeTimerRef.current = null; setClosing(false); setActiveIndex(Math.max(0, index)); setOpen(true) }
  useEffect(() => () => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current) }, [])
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open && ['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); openAt(event.key === 'ArrowDown' ? 0 : undefined); return }
    if (!open) return
    if (event.key === 'Escape') { event.preventDefault(); close(true) }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length) }
    else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); setActiveIndex(event.key === 'Home' ? 0 : options.length - 1) }
    else if (event.key === 'Enter') { event.preventDefault(); const option = options[activeIndex]; if (option) onChange(option.value); close(true) }
  }
  const selected = options.find((option) => option.value === value)?.label ?? options[0]?.label ?? ''
  return <div className={`editorial-select ${compact ? 'compact' : ''}`} ref={rootRef} onKeyDown={onKeyDown}>
    <button ref={triggerRef} type="button" className="select-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open && !closing} onClick={() => open && !closing ? close() : openAt()}><span>{selected}</span><ChevronDown size={13} /></button>
    {open && <div className={`select-popover ${closing ? 'closing' : ''}`} role="listbox" aria-label={label} aria-hidden={closing} inert={closing}>
      {options.map((option, index) => <button key={option.value} ref={(node) => { optionRefs.current[index] = node }} type="button" role="option" aria-selected={option.value === value} tabIndex={activeIndex === index ? 0 : -1} className="select-option" onPointerMove={() => setActiveIndex(index)} onClick={() => { onChange(option.value); close(true) }}><span>{option.label}</span>{option.value === value && <Check size={14} aria-hidden="true" />}</button>)}
    </div>}
  </div>
}
