const pad = (value: number) => String(value).padStart(2, '0')
const DAY_MS = 86_400_000

export const clockTime = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`

const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

// Resolves an HH:MM value to the next matching local time, rolling to tomorrow when it has already passed.
export const scheduleTarget = (time: string, now: Date) => {
  if (!/^\d{2}:\d{2}$/.test(time)) return null
  const [hours, minutes] = time.split(':').map(Number)
  const target = new Date(now)
  target.setHours(hours, minutes, 0, 0)
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1)
  return target
}

export const scheduleLabel = (target: Date, now: Date) => {
  const days = Math.round((dayStart(target) - dayStart(now)) / DAY_MS)
  const day = days === 0
    ? ''
    : days === 1
      ? 'MAÑANA '
      : `EL ${new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(target).toUpperCase()} `
  return `INICIA ${day}A LAS ${clockTime(target)}`
}

export const quickScheduleTimes = (now: Date): { label: string; time: string }[] => {
  const nextFiveMinutes = new Date(now)
  nextFiveMinutes.setSeconds(0, 0)
  nextFiveMinutes.setMinutes(Math.floor(now.getMinutes() / 5) * 5 + 5)
  const nextHour = new Date(now)
  nextHour.setMinutes(60, 0, 0)
  const inFifteen = new Date(now.getTime() + 15 * 60_000)
  const options = [
    { label: clockTime(nextFiveMinutes), time: clockTime(nextFiveMinutes) },
    { label: clockTime(nextHour), time: clockTime(nextHour) },
    { label: '+15 min', time: clockTime(inFifteen) },
  ]
  return options.filter((option, index) => options.findIndex((other) => other.time === option.time) === index)
}
