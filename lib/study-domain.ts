import type { Phase, Rating, ReviewTopic, StudyData } from '@/types/study'

export const COLORS = ['#8b9d83', '#c58d76', '#8d91b4', '#c1a56e', '#76a39a', '#b7798d', '#829bb6']
export const KEY = 'quiet-study-v1'
const LEGACY_MOCK_TASK_IDS = new Set(['task-1', 'task-2', 'task-3'])
export const todayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const addDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return todayKey(d) }
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
export const defaultData = (): StudyData => ({
  schemaVersion: 1,
  subjects: [{ id: 'math', name: 'Matemáticas', color: COLORS[0] }, { id: 'biology', name: 'Biología', color: COLORS[2] }, { id: 'writing', name: 'Redacción', color: COLORS[4] }],
  tasks: [],
  topics: [],
  sessions: [],
  settings: { focus: 25, shortBreak: 5, longBreak: 15, interval: 4, autoBreaks: false, autoFocus: false, activeRecall: true, dailyGoal: 8, goalType: 'blocks', hideSeconds: false, theme: 'dark', zenRecall: false, breakHints: true, sound: false },
  phase: 'focus', status: 'idle', remaining: 25 * 60, endsAt: null, completedFocus: 0, activeTaskId: null, activeTopicId: null,
})
export const phaseDuration = (data: StudyData, phase: Phase) => (phase === 'focus' ? data.settings.focus : phase === 'shortBreak' ? data.settings.shortBreak : data.settings.longBreak) * 60
export const scheduleReview = (topic: ReviewTopic, rating: Rating, date = todayKey()) => {
  const scale = [1, 3, 7, 14, 30]
  let interval = topic.interval
  if (rating === 'difficult') interval = 1
  else if (rating === 'learning') interval = topic.reviewCount === 0 ? 3 : Math.max(3, interval)
  else interval = scale[Math.min(scale.findIndex((step) => step > interval) < 0 ? scale.length - 1 : scale.findIndex((step) => step > interval), scale.length - 1)]
  return { interval, dueDate: addDays(date, interval), consolidated: rating === 'solid' && interval >= 30 }
}
const normalizeData = (value: Partial<StudyData>, fallback: StudyData): StudyData => {
  const sourceSettings = value.settings as (StudyData['settings'] & { preset?: string; custom?: { focus?: number; shortBreak?: number; longBreak?: number; interval?: number } }) | undefined
  const legacyDurations = sourceSettings?.preset === 'deep'
    ? { focus: 50, shortBreak: 10, longBreak: 20, interval: 3 }
    : sourceSettings?.preset === 'extended'
      ? { focus: 90, shortBreak: 15, longBreak: 25, interval: 2 }
      : sourceSettings?.preset === 'custom' && sourceSettings.custom
        ? sourceSettings.custom
        : { focus: 25, shortBreak: 5, longBreak: 15, interval: 4 }
  const { preset: _legacyPreset, custom: _legacyCustom, ...currentSettings } = sourceSettings ?? {}
  const settings = { ...fallback.settings, ...currentSettings, focus: sourceSettings?.focus ?? legacyDurations.focus ?? 25, shortBreak: sourceSettings?.shortBreak ?? legacyDurations.shortBreak ?? 5, longBreak: sourceSettings?.longBreak ?? legacyDurations.longBreak ?? 15, interval: sourceSettings?.interval ?? legacyDurations.interval ?? 4 }
  const tasks = Array.isArray(value.tasks) ? value.tasks : []
  const onlyLegacyMocks = tasks.length > 0 && tasks.every((task) => LEGACY_MOCK_TASK_IDS.has(task.id))
  const cleanedTasks = onlyLegacyMocks ? [] : tasks
  const status = value.status === 'running' && Number(value.endsAt) > Date.now() ? 'running' : value.status === 'running' ? 'idle' : value.status ?? 'idle'
  const remaining = value.status === 'running' && Number(value.endsAt) > Date.now() ? Math.ceil((Number(value.endsAt) - Date.now()) / 1000) : Number(value.remaining) || phaseDuration({ ...fallback, settings } as StudyData, value.phase ?? 'focus')
  return { ...fallback, ...value, tasks: cleanedTasks, settings, activeTaskId: cleanedTasks.some((task) => task.id === value.activeTaskId) ? value.activeTaskId ?? null : null, status, remaining, endsAt: status === 'running' ? Number(value.endsAt) : null }
}
export const safeLoad = (): StudyData => {
  const fallback = defaultData()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const value = JSON.parse(raw) as Partial<StudyData>
    if (value.schemaVersion !== 1 || !Array.isArray(value.subjects) || !Array.isArray(value.tasks) || !Array.isArray(value.topics) || !Array.isArray(value.sessions) || !value.settings) return fallback
    return normalizeData(value, fallback)
  } catch { return fallback }
}
export const normalizeImport = (value: StudyData): StudyData => normalizeData(value, defaultData())
export const validateImport = (value: unknown): value is StudyData => {
  if (!value || typeof value !== 'object') return false
  const d = value as Partial<StudyData>
  return d.schemaVersion === 1 && Array.isArray(d.subjects) && d.subjects.every((x) => x && typeof x.id === 'string' && typeof x.name === 'string') && Array.isArray(d.tasks) && d.tasks.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string') && Array.isArray(d.topics) && d.topics.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && Array.isArray(x.notes)) && Array.isArray(d.sessions) && !!d.settings && typeof d.settings === 'object'
}
