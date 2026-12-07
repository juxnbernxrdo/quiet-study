'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Plus, Sparkles, Trash2, X } from 'lucide-react'
import type { PlanTab, ReviewTopic, SaveStudy, StudyData, Subject, Task } from '@/types/study'
import { addDays, COLORS, todayKey, uid } from '@/lib/study-domain'
import { playCue } from '@/lib/audio-engine'
import { ratingLabels } from '@/lib/study-format'
import { EditorialSelect } from '@/components/editorial-select'

type PlanViewProps = {
  data: StudyData
  save: SaveStudy
  planTab: PlanTab
  setPlanTab: (tab: PlanTab) => void
  taskDraft: string
  setTaskDraft: (value: string) => void
  subjectDraft: string
  setSubjectDraft: (value: string) => void
  reviewDraft: string
  setReviewDraft: (value: string) => void
  startReview: (topic: ReviewTopic) => void
}

export function PlanView({ data, save, planTab, setPlanTab, taskDraft, setTaskDraft, subjectDraft, setSubjectDraft, reviewDraft, setReviewDraft, startReview }: PlanViewProps) {
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [addingSubject, setAddingSubject] = useState(false)
  const orderedTasks = data.tasks.slice().sort((a, b) => a.order - b.order)
  const openTasks = data.tasks.filter((task) => !task.completed).length
  const dueToday = data.topics.filter((topic) => !topic.consolidated && topic.dueDate <= todayKey())
  const upcoming = data.topics.filter((topic) => !topic.consolidated && topic.dueDate > todayKey() && topic.dueDate <= addDays(todayKey(), 7))
  const settled = data.topics.filter((topic) => topic.consolidated)
  const subjectOptions = [{ value: '', label: 'Sin materia' }, ...data.subjects.map((subject) => ({ value: subject.id, label: subject.name }))]

  const addTask = () => {
    const title = taskDraft.trim()
    if (!title) return
    save((d) => ({ ...d, tasks: [...d.tasks, { id: uid(), title, subjectId, estimate: 1, completed: false, order: d.tasks.length }] }))
    setTaskDraft('')
  }
  const addSubject = () => {
    const name = subjectDraft.trim()
    if (!name) return
    save((d) => ({ ...d, subjects: [...d.subjects, { id: uid(), name, color: COLORS[d.subjects.length % COLORS.length] }] }))
    setSubjectDraft('')
    setAddingSubject(false)
  }
  const addTopic = () => {
    const title = reviewDraft.trim()
    if (!title) return
    save((d) => ({ ...d, topics: [...d.topics, { id: uid(), title, subjectId, dueDate: todayKey(), interval: 0, reviewCount: 0, notes: [] }] }))
    setReviewDraft('')
  }
  const toggleTask = (task: Task) => {
    if (!task.completed && data.settings.soundTaskDone) void playCue('taskDone', data.settings.soundProfile, data.settings.soundVolume)
    save((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t)) }))
  }
  const moveTask = (index: number, direction: -1 | 1) => save((d) => {
    const ordered = d.tasks.slice().sort((a, b) => a.order - b.order)
    const target = index + direction
    if (target < 0 || target >= ordered.length) return d
    const [moved] = ordered.splice(index, 1)
    ordered.splice(target, 0, moved)
    return { ...d, tasks: ordered.map((t, i) => ({ ...t, order: i })) }
  })
  const removeTask = (taskId: string) => save((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== taskId), activeTaskId: d.activeTaskId === taskId ? null : d.activeTaskId }))
  const activateTask = (taskId: string) => save((d) => ({ ...d, activeTaskId: taskId, activeTopicId: null }))
  const removeSubject = (id: string) => save((d) => ({ ...d, subjects: d.subjects.filter((s) => s.id !== id), tasks: d.tasks.map((t) => (t.subjectId === id ? { ...t, subjectId: null } : t)), topics: d.topics.map((t) => (t.subjectId === id ? { ...t, subjectId: null } : t)) }))

  return <section className="page-section plan-section">
    <div className="page-intro"><div><h2>Plan de estudio</h2></div>{openTasks > 0 && <span className="plan-total">{openTasks} {openTasks === 1 ? 'pendiente' : 'pendientes'}</span>}</div>
    <div className="segment-control"><button className={planTab === 'tasks' ? 'active' : ''} onClick={() => setPlanTab('tasks')}>Tareas <span>{openTasks}</span></button><button className={planTab === 'reviews' ? 'active' : ''} onClick={() => setPlanTab('reviews')}>Repasos <span>{dueToday.length}</span></button></div>
    {planTab === 'tasks' ? <div className="plan-layout">
      <div className="plan-main">
        <form className="inline-add" onSubmit={(e) => { e.preventDefault(); addTask() }}><Plus size={17} /><input aria-label="Nueva tarea" placeholder="Añadir tarea de estudio…" value={taskDraft} onChange={(e) => setTaskDraft(e.target.value)} /><EditorialSelect label="Materia" value={subjectId ?? ''} options={subjectOptions} onChange={(value) => setSubjectId(value || null)} compact /><button type="submit" aria-label="Añadir tarea"><Plus size={17} /></button></form>
        <div className="task-list">
          {orderedTasks.map((task, index) => <TaskRow key={task.id} task={task} subject={data.subjects.find((s) => s.id === task.subjectId)} isActive={data.activeTaskId === task.id} isFirst={index === 0} isLast={index === orderedTasks.length - 1} onToggle={() => toggleTask(task)} onActivate={() => activateTask(task.id)} onMove={(direction) => moveTask(index, direction)} onRemove={() => removeTask(task.id)} />)}
          {data.tasks.length === 0 && <p className="plan-empty">Sin tareas todavía — escribe arriba para empezar.</p>}
        </div>
      </div>
      <aside className="subjects-panel">
        <h3 className="subjects-title">Materias</h3>
        <div className="subject-list">{data.subjects.map((subject) => <div className="subject-item" key={subject.id}><i style={{ background: subject.color }} /><span>{subject.name}</span><button aria-label={`Eliminar ${subject.name}`} onClick={() => removeSubject(subject.id)}><X size={13} /></button></div>)}</div>
        {addingSubject
          ? <form className="subject-add" onSubmit={(e) => { e.preventDefault(); addSubject() }}><input aria-label="Nueva materia" autoFocus value={subjectDraft} placeholder="Nombre de la materia" onChange={(e) => setSubjectDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setAddingSubject(false) }} /><button aria-label="Añadir materia"><Plus size={15} /></button></form>
          : <button type="button" className="subject-new" onClick={() => setAddingSubject(true)}><Plus size={14} /> Nueva materia</button>}
      </aside>
    </div> : <div className="reviews-view">
      <div className="inline-add review-add"><Sparkles size={17} /><input aria-label="Nuevo tema para repasar" placeholder="Añadir tema a la cola de repaso…" value={reviewDraft} onChange={(e) => setReviewDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addTopic() } }} /><EditorialSelect label="Materia para repaso" value={subjectId ?? ''} options={subjectOptions} onChange={(value) => setSubjectId(value || null)} compact /><button type="button" onClick={addTopic} aria-label="Añadir tema"><Plus size={17} /></button></div>
      <TopicGroup title="Para hoy" topics={dueToday} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} />
      <TopicGroup title="Próximos 7 días" topics={upcoming} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} />
      <TopicGroup title="Consolidados" topics={settled} data={data} startReview={startReview} save={save} expanded={expanded} setExpanded={setExpanded} />
    </div>}
  </section>
}

function TaskRow({ task, subject, isActive, isFirst, isLast, onToggle, onActivate, onMove, onRemove }: { task: Task; subject: Subject | undefined; isActive: boolean; isFirst: boolean; isLast: boolean; onToggle: () => void; onActivate: () => void; onMove: (direction: -1 | 1) => void; onRemove: () => void }) {
  return <div className={`task-row ${task.completed ? 'completed' : ''} ${isActive ? 'is-active' : ''}`}>
    <button type="button" className={`task-check ${task.completed ? 'checked' : ''}`} aria-label={task.completed ? 'Marcar pendiente' : 'Completar tarea'} onClick={onToggle}>{task.completed && <Check size={13} />}</button>
    <button type="button" className="task-info" aria-pressed={isActive} onClick={onActivate}><strong>{task.title}</strong><span>{subject && <i style={{ background: subject.color }} />}{subject?.name ?? 'Sin materia'}{isActive && <em>En curso</em>}</span></button>
    <div className="task-tools">
      <button type="button" aria-label="Subir tarea" disabled={isFirst} onClick={() => onMove(-1)}><ArrowUp size={14} /></button>
      <button type="button" aria-label="Bajar tarea" disabled={isLast} onClick={() => onMove(1)}><ArrowDown size={14} /></button>
      <button type="button" aria-label="Eliminar tarea" onClick={onRemove}><Trash2 size={14} /></button>
    </div>
  </div>
}

function TopicGroup({ title, topics, data, startReview, save, expanded, setExpanded }: { title: string; topics: ReviewTopic[]; data: StudyData; startReview: (topic: ReviewTopic) => void; save: SaveStudy; expanded: string | null; setExpanded: (id: string | null) => void }) {
  return <section className="topic-group"><div className="topic-group-head"><h3>{title}</h3><span>{topics.length}</span></div>{topics.length ? topics.map((topic) => <div className="topic-row" key={topic.id}><div className="topic-dot" /><div className="topic-main"><strong>{topic.title}</strong><span>{data.subjects.find((s) => s.id === topic.subjectId)?.name ?? 'Sin materia'} · {topic.reviewCount} {topic.reviewCount === 1 ? 'repaso' : 'repasos'}{topic.rating ? ` · ${ratingLabels[topic.rating]}` : ''}</span></div><span className="topic-date">{topic.dueDate <= todayKey() ? 'Hoy' : new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(new Date(`${topic.dueDate}T12:00:00`))}</span><div className="topic-actions"><button className="text-button" onClick={() => startReview(topic)}>Repasar ahora <ChevronRight size={14} /></button><button type="button" title="Posponer un día" onClick={() => save((d) => ({ ...d, topics: d.topics.map((t) => (t.id === topic.id ? { ...t, dueDate: addDays(t.dueDate, 1) } : t)) }))}>+1 día</button><button type="button" aria-label="Ver historial" onClick={() => setExpanded(expanded === topic.id ? null : topic.id)}><ChevronDown size={15} className={expanded === topic.id ? 'rotated' : ''} /></button></div>{expanded === topic.id && <div className="topic-history">{topic.notes.length ? topic.notes.slice().reverse().map((note) => <p key={note.id}><span>{note.date} · {ratingLabels[note.rating]}</span>{note.text}</p>) : <p className="muted">Todavía no hay notas de recuerdo.</p>}</div>}</div>) : <p className="plan-empty">Nada por ahora.</p>}</section>
}
