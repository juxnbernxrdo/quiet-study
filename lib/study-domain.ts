import type { Phase, Preset, Rating, ReviewTopic, StudyData } from '@/types/study'

export const PRESETS: Preset[] = [
  { id: 'classic', name: 'Pomodoro clásico', focus: 25, shortBreak: 5, longBreak: 15, interval: 4 },
  { id: 'deep', name: 'Estudio profundo', focus: 50, shortBreak: 10, longBreak: 20, interval: 3 },
  { id: 'extended', name: 'Bloque extendido', focus: 90, shortBreak: 15, longBreak: 25, interval: 2 },
  { id: 'custom', name: 'Personalizado', focus: 35, shortBreak: 7, longBreak: 18, interval: 4 },
]
export const COLORS = ['#8b9d83', '#c58d76', '#8d91b4', '#c1a56e', '#76a39a', '#b7798d', '#829bb6']
export const KEY = 'quiet-study-v1'
export const todayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const addDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return todayKey(d) }
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
export const defaultData = (): StudyData => ({
  schemaVersion: 1,
  subjects: [{ id: 'math', name: 'Matemáticas', color: COLORS[0] }, { id: 'biology', name: 'Biología', color: COLORS[2] }, { id: 'writing', name: 'Redacción', color: COLORS[4] }],
  tasks: [{ id: 'task-1', title: 'Repasar integrales', subjectId: 'math', estimate: 3, completed: false, order: 0 }, { id: 'task-2', title: 'Sistema nervioso', subjectId: 'biology', estimate: 2, completed: false, order: 1 }, { id: 'task-3', title: 'Ensayo: primer borrador', subjectId: 'writing', estimate: 4, completed: false, order: 2 }],
  topics: [], sessions: [], settings: { preset: 'classic', custom: PRESETS[3], autoBreaks: false, autoFocus: false, activeRecall: true, dailyGoal: 8, goalType: 'blocks', hideSeconds: false, theme: 'dark', zenRecall: false, breakHints: true, sound: false },
  phase: 'focus', status: 'idle', remaining: 25 * 60, endsAt: null, completedFocus: 0, activeTaskId: 'task-1', activeTopicId: null,
})
export const activePreset = (data: StudyData) => data.settings.preset === 'custom' ? data.settings.custom : PRESETS.find((preset) => preset.id === data.settings.preset) ?? PRESETS[0]
export const phaseDuration = (data: StudyData, phase: Phase) => { const preset = activePreset(data); return (phase === 'focus' ? preset.focus : phase === 'shortBreak' ? preset.shortBreak : preset.longBreak) * 60 }
export const scheduleReview = (topic: ReviewTopic, rating: Rating, date = todayKey()) => {
  const scale = [1, 3, 7, 14, 30]
  let interval = topic.interval
  if (rating === 'difficult') interval = 1
  else if (rating === 'learning') interval = topic.reviewCount === 0 ? 3 : Math.max(3, interval)
  else interval = scale[Math.min(scale.findIndex((step) => step > interval) < 0 ? scale.length - 1 : scale.findIndex((step) => step > interval), scale.length - 1)]
  return { interval, dueDate: addDays(date, interval), consolidated: rating === 'solid' && interval >= 30 }
}
export const safeLoad = (): StudyData => {
  const fallback = defaultData()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const value = JSON.parse(raw) as Partial<StudyData>
    if (value.schemaVersion !== 1 || !Array.isArray(value.subjects) || !Array.isArray(value.tasks) || !Array.isArray(value.topics) || !Array.isArray(value.sessions) || !value.settings) return fallback
    return { ...fallback, ...value, settings: { ...fallback.settings, ...value.settings }, status: value.status === 'running' && Number(value.endsAt) > Date.now() ? 'running' : value.status === 'running' ? 'idle' : value.status ?? 'idle', remaining: value.status === 'running' && Number(value.endsAt) > Date.now() ? Math.ceil((Number(value.endsAt) - Date.now()) / 1000) : Number(value.remaining) || fallback.remaining, endsAt: value.status === 'running' && Number(value.endsAt) > Date.now() ? Number(value.endsAt) : null }
  } catch { return fallback }
}
export const validateImport = (value: unknown): value is StudyData => {
  if (!value || typeof value !== 'object') return false
  const d = value as Partial<StudyData>
  return d.schemaVersion === 1 && Array.isArray(d.subjects) && d.subjects.every((x) => x && typeof x.id === 'string' && typeof x.name === 'string') && Array.isArray(d.tasks) && d.tasks.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string') && Array.isArray(d.topics) && d.topics.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && Array.isArray(x.notes)) && Array.isArray(d.sessions) && !!d.settings && typeof d.settings === 'object'
}
