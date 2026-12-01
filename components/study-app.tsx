'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, Clock3, Coffee, Download, Focus, Leaf, Moon, Pause, Play, Plus, RotateCcw, SkipForward, Sparkles, Sun, Target, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import type { Phase, Rating, ReviewTopic, Session, StudyData, View } from '@/types/study'
import { addDays, COLORS, defaultData, phaseDuration, normalizeImport, safeLoad, scheduleReview, todayKey, uid, validateImport, KEY } from '@/lib/study-domain'
import { playTransitionTone, startAmbientNoise, stopAmbientNoise, unlockAudio } from '@/lib/audio-engine'

const ratingLabels: Record<Rating, string> = { difficult: 'Difícil', learning: 'En proceso', solid: 'Sólido' }
const phaseLabels: Record<Phase, string> = { focus: 'FOCO', shortBreak: 'DESCANSO CORTO', longBreak: 'DESCANSO LARGO' }
const DEFAULT_PAGE_TITLE = 'Quiet Study — Pomodoro Timer'
const formatTime = (seconds: number, hideSeconds = false) => `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, '0')}:${String(hideSeconds ? 0 : Math.max(0, seconds) % 60).padStart(2, '0')}`

export function StudyApp() {
  const [data, setData] = useState<StudyData>(() => defaultData())
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('study')
  const [zen, setZen] = useState(false)
  const [recallOpen, setRecallOpen] = useState(false)
  const [recallText, setRecallText] = useState('')
  const [rating, setRating] = useState<Rating>('learning')
  const [reviewName, setReviewName] = useState('')
  const [notice, setNotice] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [planTab, setPlanTab] = useState<'tasks' | 'reviews'>('tasks')
  const [taskDraft, setTaskDraft] = useState('')
  const [subjectDraft, setSubjectDraft] = useState('')
  const [reviewDraft, setReviewDraft] = useState('')
  const [previousVisible, setPreviousVisible] = useState(false)
  const [saveRecallToQueue, setSaveRecallToQueue] = useState(true)
  const [audioReady, setAudioReady] = useState(false)
  const live = useRef(data)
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
    const unlock = () => { void unlockAudio().then(setAudioReady) }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])
  useEffect(() => {
    if (audioReady && data.settings.sound && data.phase === 'focus' && data.status === 'running') void startAmbientNoise('brown')
    else stopAmbientNoise()
    return () => stopAmbientNoise()
  }, [audioReady, data.settings.sound, data.phase, data.status])

  const finishPhase = useCallback(() => {
    playTransitionTone()
    const current = live.current
    if (current.phase === 'focus') {
      const task = current.tasks.find((item) => item.id === current.activeTaskId)
      const topic = current.topics.find((item) => item.id === current.activeTopicId)
      const session: Session = { id: uid(), date: todayKey(), subjectId: topic?.subjectId ?? task?.subjectId ?? null, taskTitle: topic?.title ?? task?.title ?? 'Estudio libre', minutes: current.settings.focus, phase: 'focus' }
      const count = current.completedFocus + 1
      const nextPhase: Phase = count % current.settings.interval === 0 ? 'longBreak' : 'shortBreak'
      const nextStatus = current.settings.autoBreaks ? 'running' : 'idle'
      const remaining = phaseDuration(current, nextPhase)
      save({ ...current, sessions: [...current.sessions, session], completedFocus: count, phase: nextPhase, status: nextStatus, remaining, endsAt: nextStatus === 'running' ? Date.now() + remaining * 1000 : null })
      if (current.settings.activeRecall) { setRecallOpen(true); setRecallText(''); setReviewName(topic?.title ?? task?.title ?? ''); setRating('learning') }
    } else {
      const nextStatus = current.settings.autoFocus ? 'running' : 'idle'
      const remaining = phaseDuration(current, 'focus')
      save({ ...current, phase: 'focus', status: nextStatus, remaining, endsAt: nextStatus === 'running' ? Date.now() + remaining * 1000 : null })
    }
  }, [save])

  useEffect(() => {
    if (!ready || data.status !== 'running' || !data.endsAt) return
    const tick = () => {
      const current = live.current
      if (current.status !== 'running' || !current.endsAt) return
      const remaining = Math.ceil((current.endsAt - Date.now()) / 1000)
      if (remaining <= 0) finishPhase()
      else save({ ...current, remaining })
    }
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [data.status, data.endsAt, ready, finishPhase, save])

  useEffect(() => {
    if (!ready) return
    const title = data.status === 'running' ? `${formatTime(data.remaining, data.settings.hideSeconds)} · ${phaseLabels[data.phase]} — Quiet Study` : DEFAULT_PAGE_TITLE
    document.title = title
    return () => { document.title = DEFAULT_PAGE_TITLE }
  }, [data.status, data.remaining, data.phase, data.settings.hideSeconds, ready])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const key = event.key.toLowerCase()
      if (key === 'escape') { if (recallOpen) setRecallOpen(false); else if (zen) setZen(false); else setShowHelp(false); return }
      if (recallOpen && ['1', '2', '3'].includes(key)) { setRating(({ '1': 'difficult', '2': 'learning', '3': 'solid' } as Record<string, Rating>)[key]); return }
      if (key === '?') setShowHelp((v) => !v)
      if (key === 'z') setZen((v) => !v)
      if (key === 'm') save((d) => ({ ...d, settings: { ...d.settings, sound: !d.settings.sound } }))
      if (key === ' ') { event.preventDefault(); toggleTimer() }
      if (key === 'r') resetPhase()
      if (key === 's') skipPhase()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const toggleTimer = () => save((d) => {
    if (d.status === 'running') { const remaining = Math.max(0, Math.ceil(((d.endsAt ?? Date.now()) - Date.now()) / 1000)); return { ...d, status: 'paused', remaining, endsAt: null } }
    const endsAt = Date.now() + d.remaining * 1000
    return { ...d, status: 'running', endsAt }
  })
  const resetPhase = () => save((d) => ({ ...d, status: 'idle', remaining: phaseDuration(d, d.phase), endsAt: null }))
  const skipPhase = () => { if (live.current.phase === 'focus') finishPhase(); else { const d = live.current; save({ ...d, phase: 'focus', status: 'idle', remaining: phaseDuration(d, 'focus'), endsAt: null }) } }
  const adjustTime = (minutes: number) => save((d) => { const base = d.status === 'running' ? Math.ceil(((d.endsAt ?? Date.now()) - Date.now()) / 1000) : d.remaining; const remaining = Math.max(60, base + minutes * 60); return { ...d, remaining, endsAt: d.status === 'running' ? Date.now() + remaining * 1000 : null } })
  const todaySessions = data.sessions.filter((session) => session.date === todayKey())
  const todayMinutes = todaySessions.reduce((total, session) => total + session.minutes, 0)
  const todayReviews = data.topics.filter((topic) => topic.dueDate <= todayKey() && !topic.consolidated)
  const activeTask = data.tasks.find((task) => task.id === data.activeTaskId)
  const activeTopic = data.topics.find((topic) => topic.id === data.activeTopicId)
  const currentSubject = data.subjects.find((subject) => subject.id === (activeTopic?.subjectId ?? activeTask?.subjectId))
  const duration = phaseDuration(data, data.phase)
  const progress = duration ? (duration - data.remaining) / duration : 0
  const isBreak = data.phase !== 'focus'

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
    save((d) => ({ ...d, activeTopicId: topic.id, activeTaskId: null, phase: 'focus', status: 'idle', remaining: phaseDuration(d, 'focus'), endsAt: null }))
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
        <div className={`timer-panel phase-${data.phase}`}>
          <div className="timer-meta"><span className="phase-label"><i />{phaseLabels[data.phase]}</span><span className="cycle-label">Bloque {Math.max(1, (data.completedFocus % data.settings.interval) + 1)} de {data.settings.interval}</span></div>
          <div className="timer-wrap"><div className="timer-progress" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} /></div><div className="timer-center"><div className="timer-readout">{formatTime(data.remaining, data.settings.hideSeconds)}</div><span className="timer-caption">{data.status === 'running' ? 'Mantén el ritmo' : data.status === 'paused' ? 'En pausa' : isBreak ? 'Tómate un respiro' : 'Listo cuando tú lo estés'}</span></div></div>
          <div className="timer-controls"><button className="timer-primary" onClick={toggleTimer}>{data.status === 'running' ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}{data.status === 'running' ? 'Pausar' : data.status === 'paused' ? 'Continuar' : 'Iniciar foco'}<kbd>Space</kbd></button><button className="timer-secondary" aria-label="Reiniciar fase" onClick={resetPhase}><RotateCcw size={17} /><kbd>R</kbd></button><button className="timer-secondary" aria-label="Saltar fase" onClick={skipPhase}><SkipForward size={17} /><kbd>S</kbd></button><button className="timer-secondary adjust-button" onClick={() => adjustTime(5)}>+5 min</button></div>
          <div className="timer-foot"><span><Clock3 size={14} />{todayMinutes} min estudiados hoy</span><button onClick={() => save((d) => ({ ...d, settings: { ...d.settings, sound: !d.settings.sound } }))} className={`sound-toggle ${data.settings.sound ? 'on' : ''}`}>{data.settings.sound ? <Volume2 size={15} /> : <VolumeX size={15} />} Sonido ambiente <kbd>M</kbd></button></div>
        </div>
        {todayReviews.length > 0 && data.status === 'idle' && data.phase === 'focus' && !zen && <button className="review-nudge" onClick={() => { setView('plan'); setPlanTab('reviews') }}><Sparkles size={16} /><span><strong>{todayReviews.length} {todayReviews.length === 1 ? 'tema listo' : 'temas listos'} para repasar hoy</strong><small>Un pequeño repaso mantiene fresco lo aprendido.</small></span><ChevronRight size={17} /></button>}
        <div className="active-goal"><div className="goal-icon"><Target size={17} /></div><div className="goal-copy"><span className="eyebrow">OBJETIVO ACTIVO</span>{activeTopic ? <><strong>{activeTopic.title}</strong><small>{data.subjects.find((s) => s.id === activeTopic.subjectId)?.name ?? 'Sin materia'} · Tema de repaso</small></> : activeTask ? <><strong>{activeTask.title}</strong><small>{data.subjects.find((s) => s.id === activeTask.subjectId)?.name ?? 'Sin materia'} · {activeTask.estimate || 1} bloques estimados</small></> : <><strong>Sin tarea activa</strong><small>Añade un objetivo de estudio cuando quieras.</small></>}</div><button className="text-button" onClick={() => setView('plan')}>Cambiar objetivo <ChevronRight size={14} /></button></div>
        {activeTopic?.notes.length ? <div className="blind-recall"><button onClick={() => setPreviousVisible((v) => !v)}><ChevronDown size={14} className={previousVisible ? 'rotated' : ''} /> Ver nota anterior después de recordar</button>{previousVisible && <p>{activeTopic.notes[activeTopic.notes.length - 1].text}</p>}</div> : null}
        <div className="daily-goal"><div className="goal-line"><span>Progreso de hoy</span><span>{data.settings.goalType === 'blocks' ? `${todaySessions.length} / ${data.settings.dailyGoal} bloques` : `${todayMinutes} / ${data.settings.dailyGoal} min`}</span></div><div className="goal-track"><i style={{ width: `${Math.min(100, (data.settings.goalType === 'blocks' ? todaySessions.length : todayMinutes) / Math.max(1, data.settings.dailyGoal) * 100)}%` }} /></div></div>
        {!zen && <p className="gentle-note">El progreso constante empieza con un solo bloque.</p>}
      </section>
    </main>
    {view !== 'study' && !zen && <div className={`panel-backdrop panel-${view}`} onClick={() => setView('study')}><aside className="context-panel" role="dialog" aria-modal={view !== 'plan'} aria-label={view === 'plan' ? 'Plan de estudio' : view === 'progress' ? 'Progreso' : 'Ajustes'} onClick={(e) => e.stopPropagation()}><button className="panel-close" onClick={() => setView('study')} aria-label="Cerrar panel"><X size={18} /></button>{view === 'plan' && <PlanView data={data} save={save} planTab={planTab} setPlanTab={setPlanTab} taskDraft={taskDraft} setTaskDraft={setTaskDraft} subjectDraft={subjectDraft} setSubjectDraft={setSubjectDraft} reviewDraft={reviewDraft} setReviewDraft={setReviewDraft} startReview={startReview} />}{view === 'progress' && <ProgressView data={data} />}{view === 'settings' && <SettingsView data={data} save={save} exportData={exportData} importData={importData} />}</aside></div>}
    {recallOpen && <div className="recall-shelf" role="dialog" aria-label="Cierre de bloque y recuerdo activo"><div className="recall-grip" /><div className="recall-title"><div><span className="eyebrow">BLOQUE COMPLETADO</span><h2>¿Qué puedes explicar hoy sin mirar tus apuntes?</h2></div><button className="icon-button" onClick={() => storeRecall(false)} aria-label="Cerrar"><X size={18} /></button></div><textarea value={recallText} onChange={(e) => setRecallText(e.target.value)} placeholder="Una idea, una fórmula o una duda pendiente…" rows={2} /><div className="rating-row">{(['difficult', 'learning', 'solid'] as Rating[]).map((value, i) => <button key={value} className={`rating-option ${rating === value ? 'selected' : ''}`} onClick={() => setRating(value)}><span className="rating-key">{i + 1}</span><span>{ratingLabels[value]}</span></button>)}</div><label className="recall-save"><input type="checkbox" checked={saveRecallToQueue} onChange={(e) => setSaveRecallToQueue(e.target.checked)} /> Guardar en cola de repaso</label><div className="recall-actions"><button className="text-button" onClick={() => storeRecall(false)}>Omitir <kbd>Esc</kbd></button><button className="button-primary" onClick={() => storeRecall(saveRecallToQueue)}><Check size={15} /> Guardar y descansar</button></div></div>}
    {showHelp && <div className="modal-backdrop" onClick={() => setShowHelp(false)}><section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">REFERENCIA RÁPIDA</span><h2 id="help-title">Atajos de teclado</h2></div><button className="icon-button" onClick={() => setShowHelp(false)} aria-label="Cerrar"><X size={17} /></button></div>{[['Space', 'Iniciar o pausar'], ['R', 'Reiniciar fase'], ['S', 'Saltar fase'], ['Z', 'Concentración total'], ['M', 'Sonido ambiente'], ['1 · 2 · 3', 'Evaluar recuerdo'], ['Esc', 'Cerrar u omitir']].map(([key, text]) => <div className="shortcut-line" key={key}><kbd>{key}</kbd><span>{text}</span></div>)}</section></div>}
    {!zen && <footer className="status-footer"><span><i /> Guardado en este dispositivo</span><span>Tu espacio, a tu ritmo.</span></footer>}
    {notice && <div className="toast-message" role="status" aria-live="polite">{notice}</div>}
  </div>
}

function PlanView({ data, save, planTab, setPlanTab, taskDraft, setTaskDraft, subjectDraft, setSubjectDraft, reviewDraft, setReviewDraft, startReview }: { data: StudyData; save: (next: StudyData | ((current: StudyData) => StudyData)) => void; planTab: 'tasks' | 'reviews'; setPlanTab: (tab: 'tasks' | 'reviews') => void; taskDraft: string; setTaskDraft: (v: string) => void; subjectDraft: string; setSubjectDraft: (v: string) => void; reviewDraft: string; setReviewDraft: (v: string) => void; startReview: (topic: ReviewTopic) => void }) {
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const addTask = () => { const title = taskDraft.trim(); if (!title) return; save((d) => ({ ...d, tasks: [...d.tasks, { id: uid(), title, subjectId, estimate: 1, completed: false, order: d.tasks.length }] })); setTaskDraft('') }
  const addSubject = () => { const name = subjectDraft.trim(); if (!name) return; save((d) => ({ ...d, subjects: [...d.subjects, { id: uid(), name, color: COLORS[d.subjects.length % COLORS.length] }] })); setSubjectDraft('') }
  const addTopic = () => { const title = reviewDraft.trim(); if (!title) return; save((d) => ({ ...d, topics: [...d.topics, { id: uid(), title, subjectId, dueDate: todayKey(), interval: 0, reviewCount: 0, notes: [] }] })); setReviewDraft('') }
  const today = data.topics.filter((topic) => !topic.consolidated && topic.dueDate <= todayKey())
  const upcoming = data.topics.filter((topic) => !topic.consolidated && topic.dueDate > todayKey() && topic.dueDate <= addDays(todayKey(), 7))
  const settled = data.topics.filter((topic) => topic.consolidated)
  return <section className="page-section"><div className="page-intro"><div><span className="eyebrow">TU RUTA DE APRENDIZAJE</span><h2>Un plan que se adapta a ti.</h2><p>Organiza lo que estudias. Vuelve a lo importante cuando toque.</p></div><span className="plan-total">{data.tasks.filter((t) => !t.completed).length} tareas abiertas</span></div><div className="segment-control"><button className={planTab === 'tasks' ? 'active' : ''} onClick={() => setPlanTab('tasks')}>Tareas <span>{data.tasks.filter((t) => !t.completed).length}</span></button><button className={planTab === 'reviews' ? 'active' : ''} onClick={() => setPlanTab('reviews')}>Repasos <span>{today.length}</span></button></div>
    {planTab === 'tasks' ? <div className="plan-layout"><div className="plan-main"><div className="section-heading"><div><h3>Mis tareas</h3><p>Elige una para convertirla en tu objetivo activo.</p></div></div><form className="inline-add" onSubmit={(e) => { e.preventDefault(); addTask() }}><Plus size={17} /><input aria-label="Nueva tarea" placeholder="Añadir una tarea de estudio…" value={taskDraft} onChange={(e) => setTaskDraft(e.target.value)} /><EditorialSelect label="Materia" value={subjectId ?? ''} options={[{ value: '', label: 'Sin materia' }, ...data.subjects.map((s) => ({ value: s.id, label: s.name }))]} onChange={(value) => setSubjectId(value || null)} compact /><button type="submit" aria-label="Añadir tarea"><Plus size={17} /></button></form><div className="task-list">{data.tasks.slice().sort((a, b) => a.order - b.order).map((task, index) => { const subject = data.subjects.find((s) => s.id === task.subjectId); return <div className={`task-row ${task.completed ? 'completed' : ''} ${data.activeTaskId === task.id ? 'is-active' : ''}`} key={task.id}><button className={`task-check ${task.completed ? 'checked' : ''}`} aria-label={task.completed ? 'Marcar pendiente' : 'Completar tarea'} onClick={() => save((d) => ({ ...d, tasks: d.tasks.map((t) => t.id === task.id ? { ...t, completed: !t.completed } : t) }))}>{task.completed && <Check size={13} />}</button><button className="task-info" onClick={() => save((d) => ({ ...d, activeTaskId: task.id, activeTopicId: null }))}><strong>{task.title}</strong><span>{subject && <i style={{ background: subject.color }} />}{subject?.name ?? 'Sin materia'} · {task.estimate} {task.estimate === 1 ? 'bloque' : 'bloques'}</span></button><div className="task-tools"><button aria-label="Subir tarea" disabled={index === 0} onClick={() => save((d) => { const tasks = d.tasks.slice().sort((a, b) => a.order - b.order); [tasks[index - 1], tasks[index]] = [tasks[index], tasks[index - 1]]; return { ...d, tasks: tasks.map((t, i) => ({ ...t, order: i })) } })}><ArrowUp size={14} /></button><button aria-label="Bajar tarea" disabled={index === data.tasks.length - 1} onClick={() => save((d) => { const tasks = d.tasks.slice().sort((a, b) => a.order - b.order); [tasks[index + 1], tasks[index]] = [tasks[index], tasks[index + 1]]; return { ...d, tasks: tasks.map((t, i) => ({ ...t, order: i })) } })}><ArrowDown size={14} /></button><button aria-label="Eliminar tarea" onClick={() => save((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== task.id), activeTaskId: d.activeTaskId === task.id ? null : d.activeTaskId }))}><Trash2 size={14} /></button></div></div> })}{data.tasks.length === 0 && <div className="empty-state"><BookOpen size={20} /><strong>Aún no hay tareas</strong><span>Añade la primera y empieza por ahí.</span></div>}</div></div><aside className="subjects-panel"><div className="section-heading"><div><h3>Materias</h3><p>Tu mapa de estudio</p></div></div><div className="subject-list">{data.subjects.map((subject) => <div className="subject-item" key={subject.id}><i style={{ background: subject.color }} /><span>{subject.name}</span><button aria-label={`Eliminar ${subject.name}`} onClick={() => save((d) => ({ ...d, subjects: d.subjects.filter((s) => s.id !== subject.id), tasks: d.tasks.map((t) => t.subjectId === subject.id ? { ...t, subjectId: null } : t), topics: d.topics.map((t) => t.subjectId === subject.id ? { ...t, subjectId: null } : t) }))}><X size={13} /></button></div>)}</div><form className="subject-add" onSubmit={(e) => { e.preventDefault(); addSubject() }}><input aria-label="Nueva materia" value={subjectDraft} onChange={(e) => setSubjectDraft(e.target.value)} placeholder="Nueva materia…" /><button aria-label="Añadir materia"><Plus size={15} /></button></form></aside></div> : <div className="reviews-view"><div className="inline-add review-add"><Sparkles size={17} /><input aria-label="Nuevo tema para repasar" placeholder="Añadir tema a la cola de repaso…" value={reviewDraft} onChange={(e) => setReviewDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTopic() } }} /><select aria-label="Materia para repaso" value={subjectId ?? ''} onChange={(e) => setSubjectId(e.target.value || null)}><option value="">Sin materia</option>{data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><button onClick={addTopic} aria-label="Añadir tema"><Plus size={17} /></button></div><TopicGroup title="Para hoy" caption="Cuando puedas, vuelve a estos temas." topics={today} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} /><TopicGroup title="Próximos 7 días" caption="Una mirada tranquila a lo que viene." topics={upcoming} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} /><TopicGroup title="Consolidados" caption="Puedes reactivar estos temas antes de un examen." topics={settled} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} /></div>}</section>
}
function TopicGroup({ title, caption, topics, data, startReview, save, expanded, setExpanded }: { title: string; caption: string; topics: ReviewTopic[]; data: StudyData; startReview: (topic: ReviewTopic) => void; save: (next: StudyData | ((current: StudyData) => StudyData)) => void; expanded: string | null; setExpanded: (id: string | null) => void }) {
  return <section className="topic-group"><div className="topic-group-head"><div><h3>{title}</h3><p>{caption}</p></div><span>{topics.length}</span></div>{topics.length ? topics.map((topic) => <div className="topic-row" key={topic.id}><div className="topic-dot" /><div className="topic-main"><strong>{topic.title}</strong><span>{data.subjects.find((s) => s.id === topic.subjectId)?.name ?? 'Sin materia'} · {topic.reviewCount} {topic.reviewCount === 1 ? 'repaso' : 'repasos'}{topic.rating ? ` · ${ratingLabels[topic.rating]}` : ''}</span></div><span className="topic-date">{topic.dueDate <= todayKey() ? 'Hoy' : new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(new Date(`${topic.dueDate}T12:00:00`))}</span><div className="topic-actions"><button className="text-button" onClick={() => startReview(topic)}>Repasar ahora <ChevronRight size={14} /></button><button title="Posponer un día" onClick={() => save((d) => ({ ...d, topics: d.topics.map((t) => t.id === topic.id ? { ...t, dueDate: addDays(t.dueDate, 1) } : t) }))}>+1 día</button><button aria-label="Ver historial" onClick={() => setExpanded(expanded === topic.id ? null : topic.id)}><ChevronDown size={15} className={expanded === topic.id ? 'rotated' : ''} /></button></div>{expanded === topic.id && <div className="topic-history">{topic.notes.length ? topic.notes.slice().reverse().map((note) => <p key={note.id}><span>{note.date} · {ratingLabels[note.rating]}</span>{note.text}</p>) : <p className="muted">Todavía no hay notas de recuerdo.</p>}</div>}</div>) : <div className="quiet-empty">No hay temas en esta sección por ahora.</div>}</section>
}
function ProgressView({ data }: { data: StudyData }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const date = todayKey(d); const sessions = data.sessions.filter((s) => s.date === date); return { date, label: new Intl.DateTimeFormat('es', { weekday: 'short' }).format(d).replace('.', ''), minutes: sessions.reduce((n, s) => n + s.minutes, 0), count: sessions.length } })
  const today = days[6]
  const subjectData = data.subjects.map((subject) => ({ ...subject, minutes: data.sessions.filter((s) => s.subjectId === subject.id).reduce((n, s) => n + s.minutes, 0) })).filter((s) => s.minutes > 0).sort((a, b) => b.minutes - a.minutes)
  const maxMinutes = Math.max(...days.map((d) => d.minutes), 1)
  return <section className="page-section"><div className="page-intro"><div><span className="eyebrow">CONSTANCIA, NO PERFECCIÓN</span><h2>Cada bloque cuenta.</h2><p>Una mirada honesta al tiempo que has dedicado a aprender.</p></div></div><div className="stats-grid"><div className="stat-card"><span>Hoy</span><strong>{Math.floor(today.minutes / 60)}<small>h</small> {today.minutes % 60}<small>min</small></strong><p>Tiempo de foco</p></div><div className="stat-card"><span>Últimos 7 días</span><strong>{Math.floor(days.reduce((n, d) => n + d.minutes, 0) / 60)}<small>h</small> {days.reduce((n, d) => n + d.minutes, 0) % 60}<small>min</small></strong><p>Tiempo de foco</p></div><div className="stat-card"><span>Bloques completos</span><strong>{data.sessions.length}</strong><p>En total</p></div><div className="stat-card"><span>Repasos activos</span><strong>{data.topics.reduce((n, t) => n + t.reviewCount, 0)}</strong><p>Con recuerdo registrado</p></div></div><div className="progress-columns"><section className="chart-panel"><div className="section-heading"><div><h3>Tu semana</h3><p>Minutos de estudio por día</p></div><span className="chart-total">{days.reduce((n, d) => n + d.minutes, 0)} min</span></div><div className="week-chart">{days.map((day) => <div className="chart-column" key={day.date}><span>{day.minutes ? `${day.minutes}m` : ''}</span><div className="chart-bar-track"><i style={{ height: `${Math.max(day.minutes ? 8 : 2, day.minutes / maxMinutes * 100)}%` }} /></div><small>{day.label}</small></div>)}</div></section><section className="chart-panel"><div className="section-heading"><div><h3>Por materia</h3><p>Distribución de tu tiempo</p></div></div>{subjectData.length ? <div className="subject-bars">{subjectData.map((subject) => <div className="subject-bar-row" key={subject.id}><div><span><i style={{ background: subject.color }} />{subject.name}</span><small>{subject.minutes} min</small></div><div className="goal-track"><i style={{ width: `${subject.minutes / subjectData[0].minutes * 100}%`, background: subject.color }} /></div></div>)}</div> : <div className="empty-state compact"><BookOpen size={19} /><span>Tus bloques aparecerán aquí.</span></div>}</section></div><section className="history-panel"><div className="section-heading"><div><h3>Actividad reciente</h3><p>Bloques de foco completados</p></div></div>{data.sessions.length ? data.sessions.slice().reverse().slice(0, 12).map((session) => <div className="history-row" key={session.id}><span className="history-dot" /><div><strong>{session.taskTitle}</strong><small>{data.subjects.find((s) => s.id === session.subjectId)?.name ?? 'Sin materia'} · {session.date}</small></div><span>{session.minutes} min</span></div>) : <div className="quiet-empty">Cuando completes tu primer bloque, lo encontrarás aquí.</div>}</section></section>
}
function SettingsView({ data, save, exportData, importData }: { data: StudyData; save: (next: StudyData | ((current: StudyData) => StudyData)) => void; exportData: () => void; importData: (file?: File) => void }) {
  const setSetting = <K extends keyof StudyData['settings']>(key: K, value: StudyData['settings'][K]) => save((d) => ({ ...d, settings: { ...d.settings, [key]: value } }))
  const browser = typeof window !== 'undefined'
  return <section className="page-section settings-section"><div className="page-intro"><div><span className="eyebrow">A TU MANERA</span><h2>Un ritmo que se siente bien.</h2><p>Ajusta el espacio para que acompañe tu forma de estudiar.</p></div></div><div className="settings-grid"><div className="settings-main"><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Clock3 size={17} /></span><div><h3>Ciclos de estudio</h3><p>Define cada duración directamente, a tu ritmo.</p></div></div><div className="time-fields">{([['focus', 'Foco (min)', 1, 180], ['shortBreak', 'Descanso corto (min)', 1, 60], ['longBreak', 'Descanso largo (min)', 1, 60], ['interval', 'Ciclos hasta descanso largo', 1, 10]] as const).map(([key, label, min, max]) => <label key={key}>{label}<input type="number" min={min} max={max} value={data.settings[key]} onChange={(e) => { const value = Math.max(min, Math.min(max, Number(e.target.value) || min)); save((d) => { const next = { ...d, settings: { ...d.settings, [key]: value } }; return { ...next, remaining: phaseDuration(next, d.phase), endsAt: d.status === 'running' ? Date.now() + phaseDuration(next, d.phase) * 1000 : null } }) }} /></label>)}</div><ToggleRow label="Iniciar descansos automáticamente" detail="Al terminar un bloque de foco." value={data.settings.autoBreaks} onChange={(v) => setSetting('autoBreaks', v)} /><ToggleRow label="Iniciar foco automáticamente" detail="Al terminar un descanso." value={data.settings.autoFocus} onChange={(v) => setSetting('autoFocus', v)} /></section><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Target size={17} /></span><div><h3>Meta diaria</h3><p>Un recordatorio amable de tu intención.</p></div></div><div className="setting-control"><label htmlFor="goal">Meta</label><div className="goal-input"><input id="goal" type="number" min="1" max="600" value={data.settings.dailyGoal} onChange={(e) => setSetting('dailyGoal', Math.max(1, Number(e.target.value) || 1))} /><EditorialSelect label="Tipo de meta" value={data.settings.goalType} options={[{ value: 'blocks', label: 'bloques' }, { value: 'minutes', label: 'minutos' }]} onChange={(value) => setSetting('goalType', value as 'blocks' | 'minutes')} compact /></div></div><ToggleRow label="Ocultar segundos en foco" detail="Solo minutos, para un ritmo visual más sereno." value={data.settings.hideSeconds} onChange={(v) => setSetting('hideSeconds', v)} /></section><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Sparkles size={17} /></span><div><h3>Recuerdo activo</h3><p>Una pausa breve para fijar lo aprendido.</p></div></div><ToggleRow label="Cierre de recuerdo al terminar foco" detail="Puedes omitirlo en cualquier momento." value={data.settings.activeRecall} onChange={(v) => setSetting('activeRecall', v)} /><ToggleRow label="Sugerencias de descanso" detail="Ideas sencillas para despejarte entre bloques." value={data.settings.breakHints} onChange={(v) => setSetting('breakHints', v)} /><ToggleRow label="Posponer recuerdo al salir de Zen" detail="El cierre aparece al volver del modo concentración." value={data.settings.zenRecall} onChange={(v) => setSetting('zenRecall', v)} /></section><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Sun size={17} /></span><div><h3>Apariencia</h3><p>Un espacio cómodo a cualquier hora.</p></div></div><div className="theme-options">{(['dark', 'light', 'system'] as const).map((theme) => <button key={theme} className={data.settings.theme === theme ? 'selected' : ''} onClick={() => setSetting('theme', theme)}>{theme === 'dark' ? <Moon size={16} /> : theme === 'light' ? <Sun size={16} /> : <Activity size={16} />}{theme === 'dark' ? 'Oscuro' : theme === 'light' ? 'Claro' : 'Sistema'}</button>)}</div></section><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Volume2 size={17} /></span><div><h3>Sonido local</h3><p>Control de sonido ambiente de foco.</p></div></div><ToggleRow label="Sonido ambiente" detail="El control M también lo activa o silencia." value={data.settings.sound} onChange={(v) => setSetting('sound', v)} /><div className="capability-note"><span className="capability-dot" />{browser && 'AudioContext' in window ? 'Audio del navegador disponible' : 'Audio disponible al interactuar con la página'}</div></section><section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Activity size={17} /></span><div><h3>Este dispositivo</h3><p>Tus datos permanecen en el navegador.</p></div></div><div className="data-actions"><button className="button-outline" onClick={exportData}><Download size={15} /> Exportar JSON</button><label className="button-outline file-label">Importar JSON<input type="file" accept="application/json,.json" onChange={(e) => importData(e.target.files?.[0])} /></label></div><p className="data-caption">La importación valida el archivo completo antes de reemplazar tus datos.</p><button className="reset-data" onClick={() => { if (window.confirm('¿Reiniciar todos los datos de estudio de este dispositivo? Esta acción no se puede deshacer.')) { localStorage.removeItem('quiet-study-v1'); window.location.reload() } }}><Trash2 size={14} /> Reiniciar todos los datos</button></section></div><aside className="settings-aside"><div className="aside-note"><span className="aside-mark"><Leaf size={17} /></span><h3>Menos presión.<br />Más curiosidad.</h3><p>Las pausas y los pequeños intentos de recordar ayudan a que lo aprendido permanezca. Ajusta o desactiva cualquier parte de este flujo.</p><span className="aside-rule" /><span className="eyebrow">HECHO PARA APRENDER A TU RITMO</span></div><div className="support-status"><span><i /> Notificaciones</span><small>Se solicitan desde el navegador cuando estén disponibles.</small><span><i /> Pantalla activa</span><small>Wake Lock depende del navegador y el contexto.</small></div></aside></div></section>
}
function EditorialSelect({ label, value, options, onChange, compact = false }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; compact?: boolean }) {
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
  const onKeyDown = (event: React.KeyboardEvent) => {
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

function ToggleRow({ label, detail, value, onChange }: { label: string; detail: string; value: boolean; onChange: (value: boolean) => void }) { return <div className="toggle-row"><span><strong>{label}</strong><small>{detail}</small></span><button role="switch" aria-checked={value} className={`switch ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><i /></button></div> }
