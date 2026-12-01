let context: AudioContext | null = null
let source: AudioBufferSourceNode | null = null
let gain: GainNode | null = null

const getContext = () => {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  context ??= new AudioContext()
  return context
}

export const unlockAudio = async () => {
  const audio = getContext()
  if (audio?.state === 'suspended') await audio.resume()
  return !!audio
}

export const startAmbientNoise = async (kind: 'brown' | 'pink' = 'brown') => {
  const audio = getContext()
  if (!audio) return false
  if (audio.state === 'suspended') await audio.resume()
  if (source) return true
  const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
  const channel = buffer.getChannelData(0)
  let brown = 0
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < channel.length; i++) {
    const white = Math.random() * 2 - 1
    if (kind === 'brown') {
      brown = (brown + 0.018 * white) / 1.018
      channel[i] = brown * 3.5
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.969 * b2 + white * 0.153852
      b3 = 0.8665 * b3 + white * 0.3104856
      b4 = 0.55 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.016898
      channel[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
      b6 = white * 0.115926
    }
  }
  const player = audio.createBufferSource()
  const volume = audio.createGain()
  player.buffer = buffer
  player.loop = true
  volume.gain.setValueAtTime(0, audio.currentTime)
  volume.gain.linearRampToValueAtTime(0.08, audio.currentTime + 0.7)
  player.connect(volume).connect(audio.destination)
  player.start()
  source = player
  gain = volume
  return true
}

export const stopAmbientNoise = () => {
  if (!context || !source || !gain) return
  const currentSource = source
  const currentGain = gain
  currentGain.gain.cancelScheduledValues(context.currentTime)
  currentGain.gain.setValueAtTime(currentGain.gain.value, context.currentTime)
  currentGain.gain.linearRampToValueAtTime(0, context.currentTime + 0.55)
  currentSource.stop(context.currentTime + 0.6)
  source = null
  gain = null
}

export const playTransitionTone = () => {
  const audio = getContext()
  if (!audio || audio.state !== 'running') return
  const oscillator = audio.createOscillator()
  const volume = audio.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(660, audio.currentTime)
  oscillator.frequency.exponentialRampToValueAtTime(880, audio.currentTime + 0.12)
  volume.gain.setValueAtTime(0.0001, audio.currentTime)
  volume.gain.exponentialRampToValueAtTime(0.07, audio.currentTime + 0.02)
  volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.45)
  oscillator.connect(volume).connect(audio.destination)
  oscillator.start()
  oscillator.stop(audio.currentTime + 0.46)
}
