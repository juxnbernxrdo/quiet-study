'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Clock3, Focus, Moon, Pause, Play, RotateCcw, SkipForward, Sparkles, Target, X } from 'lucide-react'
import type { CueName, PlanTab, Phase, Rating, ReviewTopic, Session, Settings, StudyData, View } from '@/types/study'
import { defaultData, idleFocus, KEY, MINUTE_MS, normalizeImport, phaseDuration, safeLoad, scheduleReview, shouldTakeLongBreak, todayKey, uid, validateImport } from '@/lib/study-domain'
import { playCue, unlockAudio } from '@/lib/audio-engine'
import { clockTime, scheduleLabel, scheduleTarget } from '@/lib/study-schedule'
import { formatTime, phaseLabels, ratingLabels } from '@/lib/study-format'
import { PlanView } from '@/components/plan-view'
import { ProgressView } from '@/components/progress-view'
import { ScheduleStart } from '@/components/schedule-start'
import { SettingsView } from '@/components/settings-view'

const DEFAULT_PAGE_TITLE = 'Quiet Study — Pomodoro Timer'
const PRE_ALERT_SECONDS = 60
const TIMER_TICK_MS = 250

const playTransition = (cue: CueName, settings: Settings) => {
  if (settings.soundTransitions) void playCue(cue, settings.soundProfile, settings.soundVolume)
}

const beginScheduledBlock = (data: StudyData, startedAt: number): StudyData => {
  const remaining = phaseDuration(data.settings, 'focus')
  return { ...data, phase: 'focus', status: 'running', remaining, endsAt: startedAt + remaining * 1000, blockMinutes: data.settings.focus, scheduledStartAtEpochMs: null }
}

const pageTitle = (data: StudyData, now: number) => {
  if (data.status === 'scheduled' && data.scheduledStartAtEpochMs !== null) {
    const countdown = Math.ceil((data.scheduledStartAtEpochMs - now) / 1000)
    return `${clockTime(new Date(data.scheduledStartAtEpochMs))} (${formatTime(countdown)}) · Quiet Study`
  }
  if (data.status === 'running') return `${formatTime(data.remaining, data.settings.hideSeconds)} · ${phaseLabels[data.phase]} — Quiet Study`
  return DEFAULT_PAGE_TITLE
}

export function StudyApp() {
  const [data, setData] = useState<StudyData>(() => defaultData())
  const [ready, setReady] = useState(false)
  const [clock, setClock] = useState(() => Date.now())
  const [view, setView] = useState<View>('study')
  const [zen, setZen] = useState(false)
  const [recallOpen, setRecallOpen] = useState(false)
  const [recallText, setRecallText] = useState('')
  const [rating, setRating] = useState<Rating>('learning')
  const [reviewName, setReviewName] = useState('')
  const [notice, setNotice] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [planTab, setPlanTab] = useState<PlanTab>('tasks')
  const [taskDraft, setTaskDraft] = useState('')
  const [subjectDraft, setSubjectDraft] = useState('')
  const [reviewDraft, setReviewDraft] = useState('')
  const [previousVisible, setPreviousVisible] = useState(false)
  const [saveRecallToQueue, setSaveRecallToQueue] = useState(true)
  const live = useRef(data)
  const preAlertFor = useRef<number | null>(null)
  const save = useCallback((next: StudyData | ((current: StudyData) => StudyData)) => {
    setData((current) => {
      const result = typeof next === 'function' ? next(current) : next
      live.current = result
      return result
    })
  }, [])

  useEffect(() => { const loaded = safeLoad(); live.current = loaded; setData(loaded); setReady(true) }, [])
  useEffect(() => { if (ready) { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { setNotice('No se pudo guardar: el almacenamiento del navegador está lleno.') } } }, [data, ready])
  useEffect(() => {
    const unlock = () => { void unlockAudio() }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  const finishPhase = useCallback(() => {
    const current = live.current
    if (current.phase === 'focus') {
      const task = current.tasks.find((item) => item.id === current.activeTaskId)
      const topic = current.topics.find((item) => item.id === current.activeTopicId)
      const session: Session = { id: uid(), date: todayKey(), subjectId: topic?.subjectId ?? task?.subjectId ?? null, taskTitle: topic?.title ?? task?.title ?? 'Estudio libre', minutes: current.blockMinutes, phase: 'focus' }
      const count = current.completedFocus + 1
      const accumulatedFocusMs = current.accumulatedFocusMs + current.blockMinutes * MINUTE_MS
      const nextPhase: Phase = shouldTakeLongBreak(current.settings, accumulatedFocusMs, count) ? 'longBreak' : 'shortBreak'
      const nextStatus = current.settings.autoBreaks ? 'running' : 'idle'
      const remaining = phaseDuration(current.settings, nextPhase)
      save({ ...current, sessions: [...current.sessions, session], completedFocus: count, accumulatedFocusMs, phase: nextPhase, status: nextStatus, remaining, endsAt: nextStatus === 'running' ? Date.now() + remaining * 1000 : null })
      playTransition(nextPhase === 'longBreak' ? 'longBreakStart' : 'shortBreakStart', current.settings)
      if (current.settings.activeRecall) { setRecallOpen(true); setRecallText(''); setReviewName(topic?.title ?? task?.title ?? ''); setRating('learning') }
    } else {
      const nextStatus = current.settings.autoFocus ? 'running' : 'idle'
      const remaining = phaseDuration(current.settings, 'focus')
      save({ ...current, phase: 'focus', status: nextStatus, remaining, endsAt: nextStatus === 'running' ? Date.now() + remaining * 1000 : null, blockMinutes: current.settings.focus, accumulatedFocusMs: current.phase === 'longBreak' ? 0 : current.accumulatedFocusMs })
      playTransition('breakEnd', current.settings)
    }
  }, [save])

  useEffect(() => {
    if (!ready || data.status !== 'running' || !data.endsAt) return
    const tick = () => {
      const current = live.current
      if (current.status !== 'running' || !current.endsAt) return
      const remaining = Math.ceil((current.endsAt - Date.now()) / 1000)
      if (remaining <= 0) { finishPhase(); return }
      const canPreAlert = current.phase === 'focus' && current.settings.soundPreAlert && current.blockMinutes * 60 > PRE_ALERT_SECONDS
      if (canPreAlert && remaining <= PRE_ALERT_SECONDS && preAlertFor.current !== current.endsAt) {
        preAlertFor.current = current.endsAt
        void playCue('preAlert', current.settings.soundProfile, current.settings.soundVolume)
      }
      save({ ...current, remaining })
    }
    const timer = window.setInterval(tick, TIMER_TICK_MS)
    return () => window.clearInterval(timer)
  }, [data.status, data.endsAt, ready, finishPhase, save])

  useEffect(() => {
    if (!ready || data.status !== 'scheduled') return
    const check = () => {
      const current = live.current
      if (current.status !== 'scheduled' || current.scheduledStartAtEpochMs === null) return
      const now = Date.now()
      if (now < current.scheduledStartAtEpochMs) { setClock(now); return }
      playTransition('focusStart', current.settings)
      save((d) => (d.status === 'scheduled' && d.scheduledStartAtEpochMs !== null ? beginScheduledBlock(d, d.scheduledStartAtEpochMs) : d))
    }
    check()
    const timer = window.setInterval(check, TIMER_TICK_MS)
    return () => window.clearInterval(timer)
  }, [ready, data.status, save])

  useEffect(() => {
    if (!ready) return
    document.title = pageTitle(data, clock)
    return () => { document.title = DEFAULT_PAGE_TITLE }
  }, [data, clock, ready])

  const startScheduledNow = () => {
    playTransition('focusStart', live.current.settings)
    save((d) => (d.status === 'scheduled' ? beginScheduledBlock(d, Date.now()) : d))
  }
  const toggleTimer = () => {
    const current = live.current
    if (current.status === 'scheduled') return startScheduledNow()
    if (current.status === 'running') {
      return save((d) => {
        const remaining = Math.max(0, Math.ceil(((d.endsAt ?? Date.now()) - Date.now()) / 1000))
        return { ...d, status: 'paused', remaining, endsAt: null }
      })
    }
    if (current.phase === 'focus' && current.status === 'idle') playTransition('focusStart', current.settings)
    save((d) => ({ ...d, status: 'running', endsAt: Date.now() + d.remaining * 1000 }))
  }
  const scheduleStart = (time: string) => {
    const target = scheduleTarget(time, new Date())
    if (!target) return
    void unlockAudio()
    setClock(Date.now())
    save((d) => ({ ...d, phase: 'focus', status: 'scheduled', remaining: phaseDuration(d.settings, 'focus'), blockMinutes: d.settings.focus, endsAt: null, scheduledStartAtEpochMs: target.getTime() }))
  }
  const cancelScheduledStart = () => save((d) => (d.status === 'scheduled' ? idleFocus(d) : d))
  const resetPhase = () => save((d) => ({ ...d, status: 'idle', remaining: phaseDuration(d.settings, d.phase), endsAt: null, scheduledStartAtEpochMs: null, blockMinutes: d.phase === 'focus' ? d.settings.focus : d.blockMinutes }))
  const skipPhase = () => {
    const current = live.current
    if (current.status === 'scheduled') return
    if (current.phase === 'focus') { finishPhase(); return }
    save((d) => ({ ...idleFocus(d), accumulatedFocusMs: d.phase === 'longBreak' ? 0 : d.accumulatedFocusMs }))
  }
  const adjustTime = (minutes: number) => save((d) => {
    if (d.status === 'scheduled') return d
    const base = d.status === 'running' ? Math.ceil(((d.endsAt ?? Date.now()) - Date.now()) / 1000) : d.remaining
    const remaining = Math.max(60, base + minutes * 60)
    return { ...d, remaining, endsAt: d.status === 'running' ? Date.now() + remaining * 1000 : null }
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('.schedule-popover, .editorial-select'))) return
      const key = event.key.toLowerCase()
      if (key === 'escape') { if (recallOpen) setRecallOpen(false); else if (zen) setZen(false); else setShowHelp(false); return }
      if (recallOpen && ['1', '2', '3'].includes(key)) { setRating(({ '1': 'difficult', '2': 'learning', '3': 'solid' } as Record<string, Rating>)[key]); return }
      if (key === '?') setShowHelp((v) => !v)
      if (key === 'z') setZen((v) => !v)
      if (key === ' ') { event.preventDefault(); toggleTimer() }
      if (key === 'r') resetPhase()
      if (key === 's') skipPhase()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const todaySessions = data.sessions.filter((session) => session.date === todayKey())
  const todayMinutes = todaySessions.reduce((total, session) => total + session.minutes, 0)
  const todayReviews = data.topics.filter((topic) => topic.dueDate <= todayKey() && !topic.consolidated)
  const activeTask = data.tasks.find((task) => task.id === data.activeTaskId)
  const activeTopic = data.topics.find((topic) => topic.id === data.activeTopicId)
  const duration = phaseDuration(data.settings, data.phase)
  const progress = duration ? (duration - data.remaining) / duration : 0
  const isBreak = data.phase !== 'focus'
  const isScheduled = data.status === 'scheduled'
  const scheduledAt = data.scheduledStartAtEpochMs
  const scheduledLabel = isScheduled && scheduledAt !== null ? scheduleLabel(new Date(scheduledAt), new Date(clock)) : null
  const countdown = isScheduled && scheduledAt !== null ? Math.ceil((scheduledAt - clock) / 1000) : 0
  const accumulatedMinutes = Math.floor(data.accumulatedFocusMs / MINUTE_MS)
  const cycleLabel = data.settings.longBreakMode === 'cumulative'
    ? `${accumulatedMinutes} / ${data.settings.longBreakThreshold} min para descanso largo`
    : `Bloque ${Math.max(1, (data.completedFocus % data.settings.interval) + 1)} de ${data.settings.interval}`
  const caption = isScheduled ? 'Bloque programado' : data.status === 'running' ? 'Mantén el ritmo' : data.status === 'paused' ? 'En pausa' : isBreak ? 'Tómate un respiro' : 'Listo cuando tú lo estés'

  const storeRecall = (shouldSave: boolean) => {
    if (shouldSave) {
      const title = reviewName.trim() || 'Tema de estudio'
      const date = todayKey()
      const existing = data.topics.find((topic) => topic.id === data.activeTopicId || (topic.title.toLowerCase() === title.toLowerCase() && topic.subjectId === (activeTopic?.subjectId ?? activeTask?.subjectId ?? null)))
      const topic: ReviewTopic = existing ?? { id: uid(), title, subjectId: activeTopic?.subjectId ?? activeTask?.subjectId ?? null, dueDate: date, interval: 0, reviewCount: 0, notes: [] }
      const plan = scheduleReview(topic, rating, date)
      const updated: ReviewTopic = { ...topic, title, dueDate: plan.dueDate, interval: plan.interval, reviewCount: topic.reviewCount + 1, rating, consolidated: plan.consolidated, notes: recallText.trim() ? [...topic.notes, { id: uid(), date, text: recallText.trim(), rating }] : topic.notes }
      save((d) => ({ ...d, topics: existing ? d.topics.map((item) => item.id === topic.id ? updated : item) : [...d.topics, updated], activeTopicId: topic.id }))
    }
    setRecallOpen(false)
    setNotice(shouldSave ? 'Tema guardado en tu cola de repaso.' : 'Bloque completado.')
    window.setTimeout(() => setNotice(''), 2600)
  }

  const startReview = (topic: ReviewTopic) => {
    save((d) => ({ ...idleFocus(d), activeTopicId: topic.id, activeTaskId: null }))
    setPreviousVisible(false); setView('study')
  }

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `estudio-${todayKey()}.json`; a.click(); URL.revokeObjectURL(url)
  }
  const importData = async (file?: File) => {
    if (!file) return
    try { const parsed: unknown = JSON.parse(await file.text()); if (!validateImport(parsed)) throw new Error('El archivo no coincide con el formato esperado.'); save(normalizeImport(parsed)); setNotice('Datos importados correctamente.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo leer el archivo.') }
    window.setTimeout(() => setNotice(''), 3500)
  }

  const theme = data.settings.theme === 'system' ? 'dark' : data.settings.theme
  return <div className={`app-shell ${theme} ${zen ? 'zen-mode' : ''}`}>
    {!zen && <header className="editorial-header"><button className="brand" onClick={() => setView('study')} aria-label="Volver al temporizador">quiet study<span className="brand-dot">.</span></button><button className="daily-summary" onClick={() => setView(view === 'progress' ? 'study' : 'progress')}>{Math.floor(todayMinutes / 60)} h {todayMinutes % 60} min hoy <span>· {todaySessions.length}/{data.settings.dailyGoal} bloques</span></button><nav className="editorial-actions" aria-label="Herramientas de estudio"><button className={view === 'plan' ? 'current' : ''} onClick={() => setView(view === 'plan' ? 'study' : 'plan')}>Plan{todayReviews.length > 0 && <span className="nav-count">{todayReviews.length}</span>}</button><button onClick={() => setZen(true)} aria-label="Activar modo Zen">Z</button><button onClick={() => setView(view === 'settings' ? 'study' : 'settings')} aria-label="Ajustes"><Moon size={17} /></button></nav></header>}
    <main className={`main-content ${zen ? 'zen-content' : ''}`}>
      {zen && <button className="zen-exit" onClick={() => setZen(false)}><X size={17} /> Salir de concentración</button>}
      <section className={`study-view ${view !== 'study' ? 'study-in-context' : ''}`}>
        <div className="study-heading"><div><div className="eyebrow">UN MOMENTO A LA VEZ</div><h2>Haz espacio para aprender.</h2></div><button className={`zen-button ${zen ? 'selected' : ''}`} onClick={() => setZen(true)}><Focus size={15} /> Concentración total <kbd>Z</kbd></button></div>
        <div className={`timer-panel phase-${data.phase} ${isScheduled ? 'is-scheduled' : ''}`}>
          <div className="timer-meta"><span className="phase-label"><i />{scheduledLabel ?? phaseLabels[data.phase]}</span><span className="cycle-label">{cycleLabel}</span></div>
          <div className="timer-wrap"><div className="timer-progress" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} /></div><div className="timer-center"><div className="timer-readout">{isScheduled ? formatTime(countdown) : formatTime(data.remaining, data.settings.hideSeconds)}</div><span className="timer-caption">{caption}</span></div></div>
          {isScheduled ? <div className="timer-controls"><button className="timer-primary" onClick={startScheduledNow}><Play size={17} fill="currentColor" />Iniciar ahora</button><button className="timer-secondary timer-text-action" onClick={cancelScheduledStart}>Cancelar</button></div> : <div className="timer-controls"><button className="timer-primary" onClick={toggleTimer}>{data.status === 'running' ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}{data.status === 'running' ? 'Pausar' : data.status === 'paused' ? 'Continuar' : 'Iniciar foco'}<kbd>Space</kbd></button><button className="timer-secondary" aria-label="Reiniciar fase" onClick={resetPhase}><RotateCcw size={17} /><kbd>R</kbd></button><button className="timer-secondary" aria-label="Saltar fase" onClick={skipPhase}><SkipForward size={17} /><kbd>S</kbd></button><button className="timer-secondary adjust-button" onClick={() => adjustTime(5)}>+5 min</button>{(data.status === 'idle' || data.status === 'paused') && <ScheduleStart onSchedule={scheduleStart} />}</div>}
          <div className="timer-foot"><span><Clock3 size={14} />{todayMinutes} min estudiados hoy</span></div>
        </div>
        {todayReviews.length > 0 && data.status === 'idle' && data.phase === 'focus' && !zen && <button className="review-nudge" onClick={() => { setView('plan'); setPlanTab('reviews') }}><Sparkles size={16} /><span><strong>{todayReviews.length} {todayReviews.length === 1 ? 'tema listo' : 'temas listos'} para repasar hoy</strong><small>Un pequeño repaso mantiene fresco lo aprendido.</small></span><ChevronRight size={17} /></button>}
        <div className="active-goal"><div className="goal-icon"><Target size={17} /></div><div className="goal-copy"><span className="eyebrow">OBJETIVO ACTIVO</span>{activeTopic ? <><strong>{activeTopic.title}</strong><small>{data.subjects.find((s) => s.id === activeTopic.subjectId)?.name ?? 'Sin materia'} · Tema de repaso</small></> : activeTask ? <><strong>{activeTask.title}</strong><small>{data.subjects.find((s) => s.id === activeTask.subjectId)?.name ?? 'Sin materia'}</small></> : <><strong>Sin tarea activa</strong><small>Añade un objetivo de estudio cuando quieras.</small></>}</div><button className="text-button" onClick={() => setView('plan')}>Cambiar objetivo <ChevronRight size={14} /></button></div>
        {activeTopic?.notes.length ? <div className="blind-recall"><button onClick={() => setPreviousVisible((v) => !v)}><ChevronDown size={14} className={previousVisible ? 'rotated' : ''} /> Ver nota anterior después de recordar</button>{previousVisible && <p>{activeTopic.notes[activeTopic.notes.length - 1].text}</p>}</div> : null}
        <div className="daily-goal"><div className="goal-line"><span>Progreso de hoy</span><span>{data.settings.goalType === 'blocks' ? `${todaySessions.length} / ${data.settings.dailyGoal} bloques` : `${todayMinutes} / ${data.settings.dailyGoal} min`}</span></div><div className="goal-track"><i style={{ width: `${Math.min(100, (data.settings.goalType === 'blocks' ? todaySessions.length : todayMinutes) / Math.max(1, data.settings.dailyGoal) * 100)}%` }} /></div></div>
        {!zen && <p className="gentle-note">El progreso constante empieza con un solo bloque.</p>}
      </section>
    </main>
    {view !== 'study' && !zen && <div className={`panel-backdrop panel-${view}`} onClick={() => setView('study')}><aside className="context-panel" role="dialog" aria-modal={view !== 'plan'} aria-label={view === 'plan' ? 'Plan de estudio' : view === 'progress' ? 'Progreso' : 'Ajustes'} onClick={(e) => e.stopPropagation()}><button className="panel-close" onClick={() => setView('study')} aria-label="Cerrar panel"><X size={18} /></button>{view === 'plan' && <PlanView data={data} save={save} planTab={planTab} setPlanTab={setPlanTab} taskDraft={taskDraft} setTaskDraft={setTaskDraft} subjectDraft={subjectDraft} setSubjectDraft={setSubjectDraft} reviewDraft={reviewDraft} setReviewDraft={setReviewDraft} startReview={startReview} />}{view === 'progress' && <ProgressView data={data} />}{view === 'settings' && <SettingsView data={data} save={save} exportData={exportData} importData={importData} />}</aside></div>}
    {recallOpen && <div className="recall-shelf" role="dialog" aria-label="Cierre de bloque y recuerdo activo"><div className="recall-grip" /><div className="recall-title"><div><span className="eyebrow">BLOQUE COMPLETADO</span><h2>¿Qué puedes explicar hoy sin mirar tus apuntes?</h2></div><button className="icon-button" onClick={() => storeRecall(false)} aria-label="Cerrar"><X size={18} /></button></div><textarea value={recallText} onChange={(e) => setRecallText(e.target.value)} placeholder="Una idea, una fórmula o una duda pendiente…" rows={2} /><div className="rating-row">{(['difficult', 'learning', 'solid'] as Rating[]).map((value, i) => <button key={value} className={`rating-option ${rating === value ? 'selected' : ''}`} onClick={() => setRating(value)}><span className="rating-key">{i + 1}</span><span>{ratingLabels[value]}</span></button>)}</div><label className="recall-save"><input type="checkbox" checked={saveRecallToQueue} onChange={(e) => setSaveRecallToQueue(e.target.checked)} /> Guardar en cola de repaso</label><div className="recall-actions"><button className="text-button" onClick={() => storeRecall(false)}>Omitir <kbd>Esc</kbd></button><button className="button-primary" onClick={() => storeRecall(saveRecallToQueue)}><Check size={15} /> Guardar y descansar</button></div></div>}
    {showHelp && <div className="modal-backdrop" onClick={() => setShowHelp(false)}><section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">REFERENCIA RÁPIDA</span><h2 id="help-title">Atajos de teclado</h2></div><button className="icon-button" onClick={() => setShowHelp(false)} aria-label="Cerrar"><X size={17} /></button></div>{[['Space', 'Iniciar o pausar'], ['R', 'Reiniciar fase'], ['S', 'Saltar fase'], ['Z', 'Concentración total'], ['1 · 2 · 3', 'Evaluar recuerdo'], ['Esc', 'Cerrar u omitir']].map(([key, text]) => <div className="shortcut-line" key={key}><kbd>{key}</kbd><span>{text}</span></div>)}</section></div>}
    {!zen && <footer className="status-footer"><span><i /> Guardado en este dispositivo</span><span>Tu espacio, a tu ritmo.</span></footer>}
    {notice && <div className="toast-message" role="status" aria-live="polite">{notice}</div>}
  </div>
}
