'use client'

import { useEffect, useRef, useState } from 'react'
import { Clock3 } from 'lucide-react'
import { quickScheduleTimes } from '@/lib/study-schedule'

type QuickTime = { label: string; time: string }

export function ScheduleStart({ onSchedule }: { onSchedule: (time: string) => void }) {
  const [open, setOpen] = useState(false)
  const [quickTimes, setQuickTimes] = useState<QuickTime[]>([])
  const [time, setTime] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const openPopover = () => {
    const options = quickScheduleTimes(new Date())
    setQuickTimes(options)
    setTime(options[0]?.time ?? '')
    setOpen(true)
  }
  const close = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }
  const confirm = () => {
    if (!time) return
    onSchedule(time)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return <div className="schedule-start" ref={rootRef}>
    <button ref={triggerRef} type="button" className="timer-secondary timer-text-action" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : openPopover())}><Clock3 size={15} /> Programar</button>
    {open && <div className="schedule-popover" role="dialog" aria-label="Programar inicio" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); close(true) } }}>
      <p className="schedule-title">Empezar a las</p>
      <div className="schedule-quick">{quickTimes.map((option) => <button key={`${option.label}-${option.time}`} type="button" aria-pressed={time === option.time} onClick={() => setTime(option.time)}>{option.label}</button>)}</div>
      <label className="schedule-time">Hora exacta<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      <button type="button" className="button-primary" disabled={!time} onClick={confirm}>Programar inicio</button>
    </div>}
  </div>
}
