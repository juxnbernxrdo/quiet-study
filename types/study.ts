export type Phase = 'focus' | 'shortBreak' | 'longBreak'
export type Rating = 'difficult' | 'learning' | 'solid'
export type View = 'study' | 'plan' | 'progress' | 'settings'

export type Subject = { id: string; name: string; color: string; archived?: boolean }
export type Task = { id: string; title: string; subjectId: string | null; estimate: number; completed: boolean; order: number }
export type RecallNote = { id: string; date: string; text: string; rating: Rating }
export type ReviewTopic = { id: string; title: string; subjectId: string | null; dueDate: string; interval: number; reviewCount: number; rating?: Rating; consolidated?: boolean; notes: RecallNote[] }
export type Session = { id: string; date: string; subjectId: string | null; taskTitle: string; minutes: number; phase: Phase }
export type Preset = { id: string; name: string; focus: number; shortBreak: number; longBreak: number; interval: number }
export type Settings = { preset: string; custom: Preset; autoBreaks: boolean; autoFocus: boolean; activeRecall: boolean; dailyGoal: number; goalType: 'blocks' | 'minutes'; hideSeconds: boolean; theme: 'dark' | 'light' | 'system'; zenRecall: boolean; breakHints: boolean; sound: boolean }
export type StudyData = { schemaVersion: 1; subjects: Subject[]; tasks: Task[]; topics: ReviewTopic[]; sessions: Session[]; settings: Settings; phase: Phase; status: 'idle' | 'running' | 'paused'; remaining: number; endsAt: number | null; completedFocus: number; activeTaskId: string | null; activeTopicId: string | null }
