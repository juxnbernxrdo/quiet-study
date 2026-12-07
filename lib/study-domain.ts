import type { Phase, Rating, ReviewTopic, Settings, StudyData, Subject, TimerStatus } from '@/types/study'

export const COLORS = ['#8b9d83', '#c58d76', '#8d91b4', '#c1a56e', '#76a39a', '#b7798d', '#829bb6']
export const KEY = 'quiet-study-v1'
export const MINUTE_MS = 60_000

const LEGACY_MOCK_TASK_IDS = new Set(['task-1', 'task-2', 'task-3'])
const MISSPELLED_SUBJECT = 'Programaciión'
const LONG_BREAK_MODES = ['cumulative', 'interval'] as const
const GOAL_TYPES = ['blocks', 'minutes'] as const
const THEMES = ['dark', 'light', 'system'] as const
const SOUND_PROFILES = ['bell', 'marimba', 'crystal'] as const

// Earlier builds persisted this misspelling; it is repaired on every load and import.
export const fixSpelling = (text: string) => text.replaceAll(MISSPELLED_SUBJECT, 'Programación')
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const todayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const addDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return todayKey(d) }
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

export const defaultSettings: Settings = {
  focus: 25,
  shortBreak: 5,
  longBreak: 20,
  interval: 4,
  longBreakMode: 'cumulative',
  longBreakThreshold: 90,
  autoBreaks: false,
  autoFocus: false,
  activeRecall: true,
  dailyGoal: 8,
  goalType: 'blocks',
  hideSeconds: false,
  theme: 'dark',
  zenRecall: false,
  breakHints: true,
  soundTransitions: true,
  soundPreAlert: false,
  soundTaskDone: true,
  soundProfile: 'bell',
  soundVolume: 0.75,
}

const defaultSubjects: Subject[] = [
  { id: 'math', name: 'Matemáticas', color: COLORS[0] },
  { id: 'biology', name: 'Biología', color: COLORS[2] },
  { id: 'writing', name: 'Redacción', color: COLORS[4] },
]

export const defaultData = (): StudyData => ({
  schemaVersion: 1,
  subjects: defaultSubjects.map((subject) => ({ ...subject })),
  tasks: [],
  topics: [],
  sessions: [],
  settings: { ...defaultSettings },
  phase: 'focus',
  status: 'idle',
  remaining: defaultSettings.focus * 60,
  endsAt: null,
  completedFocus: 0,
  activeTaskId: null,
  activeTopicId: null,
  accumulatedFocusMs: 0,
  blockMinutes: defaultSettings.focus,
  scheduledStartAtEpochMs: null,
})

export const phaseDuration = (settings: Settings, phase: Phase) => (phase === 'focus' ? settings.focus : phase === 'shortBreak' ? settings.shortBreak : settings.longBreak) * 60

export const idleFocus = (data: StudyData): StudyData => ({
  ...data,
  phase: 'focus',
  status: 'idle',
  remaining: phaseDuration(data.settings, 'focus'),
  endsAt: null,
  blockMinutes: data.settings.focus,
  scheduledStartAtEpochMs: null,
})

export const shouldTakeLongBreak = (settings: Settings, accumulatedFocusMs: number, completedFocus: number) =>
  settings.longBreakMode === 'cumulative'
    ? accumulatedFocusMs >= settings.longBreakThreshold * MINUTE_MS
    : completedFocus % settings.interval === 0

export const longBreakRuleSummary = (settings: Settings) => {
  if (settings.longBreakMode === 'interval') {
    return `Descanso largo de ${settings.longBreak} min cada ${settings.interval} ${settings.interval === 1 ? 'bloque' : 'bloques'}.`
  }
  const blocks = Math.max(1, Math.ceil(settings.longBreakThreshold / settings.focus))
  return `Con bloques de ${settings.focus} min: descanso largo de ${settings.longBreak} min cada ${blocks} ${blocks === 1 ? 'bloque' : 'bloques'} (${blocks * settings.focus} min acumulados).`
}

export const scheduleReview = (topic: ReviewTopic, rating: Rating, date = todayKey()) => {
  const scale = [1, 3, 7, 14, 30]
  let interval = topic.interval
  if (rating === 'difficult') interval = 1
  else if (rating === 'learning') interval = topic.reviewCount === 0 ? 3 : Math.max(3, interval)
  else interval = scale[Math.min(scale.findIndex((step) => step > interval) < 0 ? scale.length - 1 : scale.findIndex((step) => step > interval), scale.length - 1)]
  return { interval, dueDate: addDays(date, interval), consolidated: rating === 'solid' && interval >= 30 }
}

type LegacySettings = Partial<Settings> & { preset?: string; custom?: Partial<Settings> }
type StoredData = Partial<Omit<StudyData, 'settings'>> & { settings?: LegacySettings }

const legacyDurations = (source?: LegacySettings): Pick<Settings, 'focus' | 'shortBreak' | 'longBreak' | 'interval'> => {
  if (source?.preset === 'deep') return { focus: 50, shortBreak: 10, longBreak: 20, interval: 3 }
  if (source?.preset === 'extended') return { focus: 90, shortBreak: 15, longBreak: 25, interval: 2 }
  if (source?.preset === 'custom' && source.custom) {
    return { focus: source.custom.focus ?? 25, shortBreak: source.custom.shortBreak ?? 5, longBreak: source.custom.longBreak ?? 15, interval: source.custom.interval ?? 4 }
  }
  return { focus: 25, shortBreak: 5, longBreak: 15, interval: 4 }
}

const numberOr = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
const boolOr = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
const choose = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => (options as readonly unknown[]).includes(value) ? (value as T) : fallback

// Builds settings from known keys only, so retired fields such as the ambient-noise toggle are dropped.
const normalizeSettings = (source?: LegacySettings): Settings => {
  const legacy = legacyDurations(source)
  return {
    focus: clamp(numberOr(source?.focus, legacy.focus), 1, 180),
    shortBreak: clamp(numberOr(source?.shortBreak, legacy.shortBreak), 1, 60),
    longBreak: clamp(numberOr(source?.longBreak, legacy.longBreak), 1, 120),
    interval: clamp(numberOr(source?.interval, legacy.interval), 1, 10),
    longBreakMode: choose(source?.longBreakMode, LONG_BREAK_MODES, defaultSettings.longBreakMode),
    longBreakThreshold: clamp(numberOr(source?.longBreakThreshold, defaultSettings.longBreakThreshold), 30, 240),
    autoBreaks: boolOr(source?.autoBreaks, defaultSettings.autoBreaks),
    autoFocus: boolOr(source?.autoFocus, defaultSettings.autoFocus),
    activeRecall: boolOr(source?.activeRecall, defaultSettings.activeRecall),
    dailyGoal: Math.max(1, numberOr(source?.dailyGoal, defaultSettings.dailyGoal)),
    goalType: choose(source?.goalType, GOAL_TYPES, defaultSettings.goalType),
    hideSeconds: boolOr(source?.hideSeconds, defaultSettings.hideSeconds),
    theme: choose(source?.theme, THEMES, defaultSettings.theme),
    zenRecall: boolOr(source?.zenRecall, defaultSettings.zenRecall),
    breakHints: boolOr(source?.breakHints, defaultSettings.breakHints),
    soundTransitions: boolOr(source?.soundTransitions, defaultSettings.soundTransitions),
    soundPreAlert: boolOr(source?.soundPreAlert, defaultSettings.soundPreAlert),
    soundTaskDone: boolOr(source?.soundTaskDone, defaultSettings.soundTaskDone),
    soundProfile: choose(source?.soundProfile, SOUND_PROFILES, defaultSettings.soundProfile),
    soundVolume: clamp(numberOr(source?.soundVolume, defaultSettings.soundVolume), 0, 1),
  }
}

const normalizeData = (value: StoredData): StudyData => {
  const settings = normalizeSettings(value.settings)
  const now = Date.now()
  const endsAt = Number(value.endsAt)
  const scheduledAt = Number(value.scheduledStartAtEpochMs)
  const isScheduled = value.status === 'scheduled' && Number.isFinite(scheduledAt)
  const isRunning = value.status === 'running' && Number.isFinite(endsAt) && endsAt > now
  const status: TimerStatus = isScheduled ? 'scheduled' : isRunning ? 'running' : value.status === 'paused' ? 'paused' : 'idle'
  const phase: Phase = isScheduled ? 'focus' : value.phase ?? 'focus'
  const remaining = isRunning
    ? Math.ceil((endsAt - now) / 1000)
    : isScheduled ? phaseDuration(settings, 'focus') : Number(value.remaining) || phaseDuration(settings, phase)

  const storedTasks = Array.isArray(value.tasks) ? value.tasks : []
  const onlyLegacyMocks = storedTasks.length > 0 && storedTasks.every((task) => LEGACY_MOCK_TASK_IDS.has(task.id))
  const tasks = onlyLegacyMocks ? [] : storedTasks
  const topics = Array.isArray(value.topics) ? value.topics : []
  const sessions = Array.isArray(value.sessions) ? value.sessions : []
  const subjects = Array.isArray(value.subjects) ? value.subjects : defaultSubjects

  return {
    schemaVersion: 1,
    subjects: subjects.map((subject) => ({ ...subject, name: fixSpelling(subject.name) })),
    tasks: tasks.map((task) => ({ ...task, title: fixSpelling(task.title) })),
    topics: topics.map((topic) => ({ ...topic, title: fixSpelling(topic.title) })),
    sessions: sessions.map((session) => ({ ...session, taskTitle: fixSpelling(session.taskTitle) })),
    settings,
    phase,
    status,
    remaining,
    endsAt: isRunning ? endsAt : null,
    completedFocus: Math.max(0, Math.floor(numberOr(value.completedFocus, 0))),
    activeTaskId: tasks.some((task) => task.id === value.activeTaskId) ? value.activeTaskId ?? null : null,
    activeTopicId: topics.some((topic) => topic.id === value.activeTopicId) ? value.activeTopicId ?? null : null,
    accumulatedFocusMs: Math.max(0, numberOr(value.accumulatedFocusMs, 0)),
    blockMinutes: clamp(numberOr(value.blockMinutes, settings.focus), 1, 180),
    scheduledStartAtEpochMs: isScheduled ? scheduledAt : null,
  }
}

const isStoredData = (value: StoredData) =>
  value.schemaVersion === 1 && Array.isArray(value.subjects) && Array.isArray(value.tasks) && Array.isArray(value.topics) && Array.isArray(value.sessions) && !!value.settings

export const safeLoad = (): StudyData => {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultData()
    const value = JSON.parse(raw) as StoredData
    return isStoredData(value) ? normalizeData(value) : defaultData()
  } catch { return defaultData() }
}

export const normalizeImport = (value: StudyData): StudyData => normalizeData(value)

export const validateImport = (value: unknown): value is StudyData => {
  if (!value || typeof value !== 'object') return false
  const d = value as Partial<StudyData>
  return d.schemaVersion === 1 && Array.isArray(d.subjects) && d.subjects.every((x) => x && typeof x.id === 'string' && typeof x.name === 'string') && Array.isArray(d.tasks) && d.tasks.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string') && Array.isArray(d.topics) && d.topics.every((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && Array.isArray(x.notes)) && Array.isArray(d.sessions) && !!d.settings && typeof d.settings === 'object'
}
