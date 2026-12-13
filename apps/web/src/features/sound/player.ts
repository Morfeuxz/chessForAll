import type { SoundKind } from './moveSound'
import { isSoundEnabled } from './settings'

/*
 * Every sound is made here with the Web Audio API, so the site ships no audio
 * files and borrows none: a short filtered noise burst sounds like a piece
 * set down on wood, and plain tones make the chimes.
 */

let context: AudioContext | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null
  if (!context) {
    context = new AudioContext()
    // Browsers keep audio suspended until the user interacts with the page.
    const resume = () => void context?.resume()
    window.addEventListener('pointerdown', resume, { passive: true })
    window.addEventListener('keydown', resume)
  }
  return context
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

/** A wooden knock: a noise burst through a band-pass filter plus a low thump. */
function knock(ctx: AudioContext, at: number, pitch: number, volume: number) {
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  filter.Q.value = 2.5
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.07)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(at)
  source.stop(at + 0.08)

  const thump = ctx.createOscillator()
  thump.type = 'sine'
  thump.frequency.setValueAtTime(pitch / 8, at)
  thump.frequency.exponentialRampToValueAtTime(pitch / 16, at + 0.06)
  const thumpGain = ctx.createGain()
  thumpGain.gain.setValueAtTime(volume * 0.8, at)
  thumpGain.gain.exponentialRampToValueAtTime(0.001, at + 0.07)
  thump.connect(thumpGain).connect(ctx.destination)
  thump.start(at)
  thump.stop(at + 0.08)
}

/** A soft tone with a quick attack and a fading tail. */
function tone(ctx: AudioContext, at: number, frequency: number, length: number, volume: number, type: OscillatorType = 'sine') {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.value = frequency
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

const recipes: Record<SoundKind, (ctx: AudioContext, t: number) => void> = {
  move: (ctx, t) => knock(ctx, t, 1600, 0.5),
  capture: (ctx, t) => {
    knock(ctx, t, 2200, 0.6)
    knock(ctx, t + 0.045, 1300, 0.45)
  },
  castle: (ctx, t) => {
    knock(ctx, t, 1600, 0.5)
    knock(ctx, t + 0.11, 1400, 0.45)
  },
  promote: (ctx, t) => {
    knock(ctx, t, 1600, 0.4)
    tone(ctx, t + 0.04, 784, 0.18, 0.12)
    tone(ctx, t + 0.12, 1047, 0.3, 0.12)
  },
  check: (ctx, t) => {
    knock(ctx, t, 1600, 0.45)
    tone(ctx, t + 0.03, 988, 0.22, 0.14, 'triangle')
  },
  gameStart: (ctx, t) => {
    tone(ctx, t, 523, 0.2, 0.13)
    tone(ctx, t + 0.12, 784, 0.35, 0.13)
  },
  gameEnd: (ctx, t) => {
    for (const f of [392, 494, 587]) tone(ctx, t, f, 0.9, 0.08)
    tone(ctx, t + 0.15, 784, 0.8, 0.06)
  },
  lowTime: (ctx, t) => {
    tone(ctx, t, 1320, 0.06, 0.1, 'square')
    tone(ctx, t + 0.14, 1320, 0.06, 0.1, 'square')
  },
}

/** Plays a sound unless the user turned sounds off. Never throws. */
export function playSound(kind: SoundKind, delaySeconds = 0) {
  if (!isSoundEnabled()) return
  try {
    const ctx = audio()
    if (!ctx) return
    if (ctx.state === 'suspended') void ctx.resume()
    recipes[kind](ctx, ctx.currentTime + 0.01 + delaySeconds)
  } catch {
    // Audio is a nicety: a browser without it just stays quiet.
  }
}
