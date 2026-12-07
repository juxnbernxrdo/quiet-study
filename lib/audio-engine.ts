import type { CueName, SoundProfile } from '@/types/study'

type Overtone = { ratio: number; gain: number; decay: number }
type Voice = { wave: OscillatorType; attack: number; overtones: Overtone[] }
type Note = { frequency: number; start: number; length: number; level: number }

const VOICES: Record<SoundProfile, Voice> = {
  bell: { wave: 'sine', attack: 0.005, overtones: [{ ratio: 1, gain: 1, decay: 1 }, { ratio: 2.01, gain: 0.32, decay: 0.55 }, { ratio: 3.02, gain: 0.16, decay: 0.3 }] },
  marimba: { wave: 'triangle', attack: 0.004, overtones: [{ ratio: 1, gain: 1, decay: 0.42 }, { ratio: 4, gain: 0.2, decay: 0.1 }] },
  crystal: { wave: 'sine', attack: 0.006, overtones: [{ ratio: 1, gain: 0.9, decay: 1.2 }, { ratio: 2.4, gain: 0.28, decay: 0.7 }, { ratio: 5.1, gain: 0.08, decay: 0.25 }] },
}

const CUES: Record<CueName, Note[]> = {
  focusStart: [{ frequency: 293.66, start: 0, length: 1.1, level: 0.9 }, { frequency: 440, start: 0.18, length: 1.1, level: 1 }],
  shortBreakStart: [{ frequency: 440, start: 0, length: 1.5, level: 0.9 }, { frequency: 329.63, start: 0.24, length: 1.5, level: 1 }],
  longBreakStart: [{ frequency: 369.99, start: 0, length: 2.2, level: 0.9 }, { frequency: 440, start: 0.2, length: 2.2, level: 0.95 }, { frequency: 587.33, start: 0.4, length: 2.2, level: 1 }],
  breakEnd: [{ frequency: 329.63, start: 0, length: 0.9, level: 0.9 }, { frequency: 493.88, start: 0.16, length: 1.1, level: 1 }],
  preAlert: [{ frequency: 659.25, start: 0, length: 0.5, level: 0.6 }],
  taskDone: [{ frequency: 1046.5, start: 0, length: 0.25, level: 0.4 }],
}

const PEAK_GAIN = 0.3
const MASTER_LEVEL = 0.5

let context: AudioContext | null = null
let output: GainNode | null = null

const getContext = () => {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  context ??= new AudioContext()
  return context
}

// The compressor keeps several overlapping partials at a clear, even level on small speakers and headphones.
const getOutput = (audio: AudioContext) => {
  if (!output) {
    const compressor = audio.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.knee.value = 12
    compressor.ratio.value = 4
    output = audio.createGain()
    output.connect(compressor).connect(audio.destination)
  }
  return output
}

const scheduleOvertone = (audio: AudioContext, destination: AudioNode, voice: Voice, note: Note, overtone: Overtone, start: number) => {
  const oscillator = audio.createOscillator()
  const envelope = audio.createGain()
  const end = start + Math.max(voice.attack * 2, note.length * overtone.decay)
  oscillator.type = voice.wave
  oscillator.frequency.value = note.frequency * overtone.ratio
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(PEAK_GAIN * note.level * overtone.gain, start + voice.attack)
  envelope.gain.exponentialRampToValueAtTime(0.0001, end)
  oscillator.connect(envelope).connect(destination)
  oscillator.start(start)
  oscillator.stop(end + 0.05)
}

export const unlockAudio = async () => {
  const audio = getContext()
  if (!audio) return false
  if (audio.state === 'suspended') await audio.resume().catch(() => undefined)
  return audio.state === 'running'
}

export const playCue = async (cue: CueName, profile: SoundProfile, volume: number) => {
  const audio = getContext()
  if (!audio) return
  if (audio.state === 'suspended') await audio.resume().catch(() => undefined)
  if (audio.state !== 'running') return
  const destination = getOutput(audio)
  destination.gain.setValueAtTime(MASTER_LEVEL * Math.min(1, Math.max(0, volume)), audio.currentTime)
  const voice = VOICES[profile]
  const origin = audio.currentTime + 0.02
  for (const note of CUES[cue]) {
    for (const overtone of voice.overtones) scheduleOvertone(audio, destination, voice, note, overtone, origin + note.start)
  }
}
