import type { Phase, Rating } from '@/types/study'

export const phaseLabels: Record<Phase, string> = { focus: 'FOCO', shortBreak: 'DESCANSO CORTO', longBreak: 'DESCANSO LARGO' }
export const ratingLabels: Record<Rating, string> = { difficult: 'Difícil', learning: 'En proceso', solid: 'Sólido' }

export const formatTime = (seconds: number, hideSeconds = false) => `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, '0')}:${String(hideSeconds ? 0 : Math.max(0, seconds) % 60).padStart(2, '0')}`
