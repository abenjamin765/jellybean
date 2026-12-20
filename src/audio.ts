// Audio: sound events on the timeline (compiled from `sound` on cues), synthesized here into PCM and muxed into video.
// Every voice is generated from math and a seeded PRNG: no samples, so the audio is original and the same source
// gives byte-identical PCM. Pure Node, no dependencies; ffmpeg only encodes.
import { spawn } from 'node:child_process'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import type { AudioEvent, Compiled, Voice } from './model'

export const RATE = 48000

/** Voice defaults: base pitch (Hz), length (ms), level. `note` on an event shifts the pitch in semitones. */
const VOICES: Record<Voice, { hz: number; ms: number; gain: number }> = {
  tick: { hz: 3200, ms: 30, gain: 0.32 },    // a key: bright, dry, very short
  tap: { hz: 1400, ms: 70, gain: 0.45 },     // a soft click on glass
  pop: { hz: 880, ms: 90, gain: 0.5 },       // something appearing: a falling sine blip
  thock: { hz: 190, ms: 160, gain: 0.7 },    // something landing: a muted wooden knock
  pluck: { hz: 220, ms: 900, gain: 0.42 },   // plucked string (Karplus–Strong): the score's melody
  bell: { hz: 660, ms: 2600, gain: 0.32 },   // FM bell: the signature
  kick: { hz: 110, ms: 280, gain: 0.85 },    // the pulse
  hat: { hz: 8000, ms: 45, gain: 0.16 },     // noise tick for the groove
  sub: { hz: 55, ms: 600, gain: 0.26 },       // sine bass note
  pad: { hz: 220, ms: 3000, gain: 0.12 },    // soft detuned chord tone, slow attack
  swell: { hz: 0, ms: 900, gain: 0.22 },     // filtered noise rising into a moment (camera moves)
  keys: { hz: 261.63, ms: 2600, gain: 0.34 }, // a soft piano note (C4): struck, slightly inharmonic partials, felt hammer
}

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1 }

/** One voice, mono, at `hz`, `n` samples long. */
function voice(v: Voice, hz: number, n: number, noise: () => number): Float32Array {
  const out = new Float32Array(n), T = 1 / RATE
  const env = (i: number, a: number, d: number) => Math.min(1, i / (a * RATE)) * Math.exp(-i / (d * RATE))
  switch (v) {
    case 'tick': { let lp = 0; for (let i = 0; i < n; i++) { const x = noise(); const hp = x - lp; lp += 0.35 * (x - lp); out[i] = (0.7 * hp + 0.3 * Math.sin(2 * Math.PI * hz * i * T)) * env(i, 0.0005, 0.006) } break }
    case 'tap': for (let i = 0; i < n; i++) out[i] = (Math.sin(2 * Math.PI * hz * i * T) + 0.25 * noise() * Math.exp(-i / (0.002 * RATE))) * env(i, 0.001, 0.018); break
    case 'pop': { let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * hz * (0.45 + 0.55 * Math.exp(-i / (0.02 * RATE))) * T; out[i] = Math.sin(ph) * env(i, 0.002, 0.03) } break }
    case 'thock': { let ph = 0, lp = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * hz * (1 + 0.6 * Math.exp(-i / (0.008 * RATE))) * T; lp += 0.08 * (noise() - lp); out[i] = (Math.sin(ph) + 1.5 * lp * Math.exp(-i / (0.01 * RATE))) * env(i, 0.001, 0.045) } break }
    case 'pluck': { // Karplus–Strong: a noise burst through a damped delay line
      const len = Math.max(2, Math.round(RATE / hz)), line = new Float32Array(len)
      for (let i = 0; i < len; i++) line[i] = noise()
      for (let i = 0, p = 0; i < n; i++, p = (p + 1) % len) { const nx = line[(p + 1) % len]; out[i] = line[p]; line[p] = 0.996 * 0.5 * (line[p] + nx) }
      for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / (0.002 * RATE)) * Math.min(1, (n - i) / (0.05 * RATE))
      break
    }
    case 'bell': for (let i = 0; i < n; i++) { const t = i * T, idx = 3.5 * Math.exp(-t / 0.5); out[i] = Math.sin(2 * Math.PI * hz * t + idx * Math.sin(2 * Math.PI * hz * 1.4 * t)) * env(i, 0.002, 0.8) } break
    case 'kick': { let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * (hz * 0.42 + hz * 1.3 * Math.exp(-i / (0.03 * RATE))) * T; out[i] = Math.tanh(1.6 * Math.sin(ph)) * env(i, 0.001, 0.09) } break }
    case 'hat': { let lp = 0; for (let i = 0; i < n; i++) { const x = noise(); lp += 0.6 * (x - lp); out[i] = (x - lp) * env(i, 0.0005, 0.012) } break }
    case 'sub': for (let i = 0; i < n; i++) out[i] = Math.sin(2 * Math.PI * hz * i * T) * Math.min(1, i / (0.01 * RATE)) * Math.min(1, (n - i) / (0.12 * RATE)); break
    case 'pad': for (let i = 0; i < n; i++) { const t = i * T; let s = 0; for (const d of [-0.12, 0, 0.11]) { const f = hz * 2 ** (d / 12); s += Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t) } out[i] = s / 4 * Math.min(1, t / 0.6) * Math.min(1, (n - i) / (0.9 * RATE)) } break
    case 'keys': { // partials k·f·√(1+Bk²) (string stiffness), higher ones dying faster; a short felt thump at the strike
      const B = 0.0004, amps = [1, 0.42, 0.22, 0.12, 0.07, 0.04], dec = [1.6, 1.0, 0.7, 0.45, 0.32, 0.24]
      let lp = 0
      for (let i = 0; i < n; i++) {
        const t = i * T; let s = 0
        for (let k = 0; k < amps.length; k++) { const p = k + 1; s += amps[k] * Math.sin(2 * Math.PI * hz * p * Math.sqrt(1 + B * p * p) * t + k) * Math.exp(-t / dec[k]) }
        lp += 0.05 * (noise() - lp)
        out[i] = (s / 1.6 + 2 * lp * Math.exp(-t / 0.012)) * Math.min(1, i / (0.003 * RATE)) * Math.min(1, (n - i) / (0.08 * RATE))
      }
      break
    }
    case 'swell': { let lp = 0; for (let i = 0; i < n; i++) { const k = i / n; lp += (0.01 + 0.25 * k * k) * (noise() - lp); out[i] = lp * 2.2 * k * k * Math.min(1, (n - i) / (0.03 * RATE)) } break }
  }
  return out
}

/** Schroeder reverb (4 combs, 2 allpasses) on the send, for a little room. */
function reverb(x: Float32Array) {
  const y = new Float32Array(x.length)
  for (const [d, g] of [[1557, 0.8], [1617, 0.79], [1491, 0.81], [1422, 0.78]] as const) {
    const L = Math.round(d * RATE / 44100), buf = new Float32Array(L); let lp = 0
    for (let i = 0, p = 0; i < x.length; i++, p = (p + 1) % L) { const o = buf[p]; lp = 0.7 * o + 0.3 * lp; buf[p] = x[i] + g * lp; y[i] += o / 4 }
  }
  for (const d of [225, 556]) {
    const L = Math.round(d * RATE / 44100), buf = new Float32Array(L)
    for (let i = 0, p = 0; i < y.length; i++, p = (p + 1) % L) { const b = buf[p], v = y[i]; buf[p] = v + 0.5 * b; y[i] = b - 0.5 * buf[p] }
  }
  return y
}

const DRIVE = 1.8 // into the tanh soft clip: tames transient peaks so the mix sits near −15 LUFS
/** The production's sound, stereo interleaved float PCM at 48 kHz, exactly `c.duration` long. */
export function renderAudio(c: Pick<Compiled, 'duration' | 'audio'>, seed = 1): Float32Array {
  const n = Math.ceil((c.duration / 1000) * RATE), L = new Float32Array(n), R = new Float32Array(n), send = new Float32Array(n)
  ;(c.audio ?? []).forEach((e, k) => {
    const v = VOICES[e.voice], hz = v.hz * 2 ** ((e.note ?? 0) / 12)
    const s = voice(e.voice, hz, Math.round(((e.ms ?? v.ms) / 1000) * RATE), rng(seed * 7919 + k))
    if (e.lp) { const a = 1 - Math.exp(-2 * Math.PI * e.lp / RATE); let y1 = 0, y2 = 0; for (let i = 0; i < s.length; i++) { y1 += a * (s[i] - y1); y2 += a * (y1 - y2); s[i] = y2 } }
    const g = v.gain * (e.gain ?? 1), pan = e.pan ?? 0, gl = g * Math.cos((pan + 1) * Math.PI / 4), gr = g * Math.sin((pan + 1) * Math.PI / 4)
    const at = Math.round((e.t / 1000) * RATE), wet = e.wet ?? 0.25
    for (let i = 0; i < s.length && at + i < n; i++) { if (at + i < 0) continue; L[at + i] += s[i] * gl; R[at + i] += s[i] * gr; send[at + i] += s[i] * g * wet }
  })
  const wet = reverb(send), out = new Float32Array(2 * n)
  let peak = 0
  for (let i = 0; i < n; i++) { out[2 * i] = Math.tanh(DRIVE * (L[i] + wet[i])); out[2 * i + 1] = Math.tanh(DRIVE * (R[i] + wet[i])); peak = Math.max(peak, Math.abs(out[2 * i]), Math.abs(out[2 * i + 1])) }
  const k = peak > 0 ? 0.89 / peak : 1 // peak at −1 dBFS
  for (let i = 0; i < out.length; i++) out[i] *= k
  return out
}

/** 16-bit PCM WAV. */
export function wav(pcm: Float32Array): Buffer {
  const b = Buffer.alloc(44 + pcm.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40)
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + 2 * i)
  return b
}

const ACODEC: Record<string, string[]> = { mp4: ['-c:a', 'aac', '-b:a', '192k'], webm: ['-c:a', 'libopus', '-b:a', '160k'], mov: ['-c:a', 'pcm_s16le'] }

/** Add the production's sound to an encoded video file in place (video stream copied untouched). No events: no-op. */
export async function muxAudio(c: Compiled, file: string) {
  if (!c.audio?.length) return
  const ext = file.split('.').pop()!, tmpWav = `${file}.audio.wav`, tmp = `${file}.mux.${ext}`
  writeFileSync(tmpWav, wav(renderAudio(c)))
  await new Promise<void>((ok, fail) => {
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-i', tmpWav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...(ACODEC[ext] ?? ACODEC.mp4), ...(ext === 'mp4' ? ['-movflags', '+faststart'] : []), tmp], { stdio: 'inherit' })
    ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg (audio mux) exited ${code}`))))
  })
  renameSync(tmp, file); rmSync(tmpWav)
}

export type { AudioEvent, Voice }
