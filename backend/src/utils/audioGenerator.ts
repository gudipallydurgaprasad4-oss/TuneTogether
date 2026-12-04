import fs from 'fs';
import path from 'path';
import { SongGenre, SongLanguage } from '../models/Song.js';

export interface DemoTheme {
  key: string;
  language: SongLanguage;
  genre: SongGenre;
  duration: number;
  bpm: number;
  rootMidi: number;
  scale: number[];
  waveform: 'warm' | 'bright' | 'punchy';
}

const DEMO_DIR = path.resolve(process.cwd(), 'data', 'demo-audio');

export const DEMO_THEMES: DemoTheme[] = [
  // Telugu
  { key: 'telugu-romantic', language: 'Telugu', genre: 'Romantic', duration: 24, bpm: 84, rootMidi: 60, scale: [0, 2, 4, 7, 9], waveform: 'warm' },
  { key: 'telugu-party', language: 'Telugu', genre: 'Item / Party', duration: 22, bpm: 124, rootMidi: 62, scale: [0, 2, 3, 5, 7, 10], waveform: 'punchy' },
  { key: 'telugu-action', language: 'Telugu', genre: 'Action', duration: 24, bpm: 132, rootMidi: 57, scale: [0, 2, 3, 7, 8], waveform: 'punchy' },
  { key: 'telugu-drama', language: 'Telugu', genre: 'Drama', duration: 26, bpm: 76, rootMidi: 59, scale: [0, 2, 3, 5, 7, 8, 11], waveform: 'warm' },
  { key: 'telugu-other', language: 'Telugu', genre: 'Other', duration: 22, bpm: 98, rootMidi: 64, scale: [0, 2, 4, 7, 9], waveform: 'bright' },
  // Hindi
  { key: 'hindi-romantic', language: 'Hindi', genre: 'Romantic', duration: 25, bpm: 80, rootMidi: 62, scale: [0, 2, 4, 7, 9], waveform: 'warm' },
  { key: 'hindi-party', language: 'Hindi', genre: 'Item / Party', duration: 22, bpm: 128, rootMidi: 65, scale: [0, 2, 4, 5, 7, 9, 10], waveform: 'punchy' },
  { key: 'hindi-action', language: 'Hindi', genre: 'Action', duration: 24, bpm: 136, rootMidi: 55, scale: [0, 2, 3, 5, 7, 10], waveform: 'punchy' },
  { key: 'hindi-drama', language: 'Hindi', genre: 'Drama', duration: 26, bpm: 74, rootMidi: 60, scale: [0, 1, 4, 5, 7, 8, 11], waveform: 'warm' },
  { key: 'hindi-other', language: 'Hindi', genre: 'Other', duration: 22, bpm: 102, rootMidi: 67, scale: [0, 2, 4, 7, 9], waveform: 'bright' },
  // English
  { key: 'english-romantic', language: 'English', genre: 'Romantic', duration: 24, bpm: 88, rootMidi: 65, scale: [0, 2, 4, 7, 9, 11], waveform: 'warm' },
  { key: 'english-party', language: 'English', genre: 'Item / Party', duration: 22, bpm: 122, rootMidi: 60, scale: [0, 3, 5, 7, 10], waveform: 'punchy' },
  { key: 'english-action', language: 'English', genre: 'Action', duration: 24, bpm: 140, rootMidi: 57, scale: [0, 2, 3, 5, 7, 10], waveform: 'punchy' },
  { key: 'english-drama', language: 'English', genre: 'Drama', duration: 26, bpm: 78, rootMidi: 62, scale: [0, 2, 3, 5, 7, 8, 10], waveform: 'warm' },
  { key: 'english-other', language: 'English', genre: 'Other', duration: 22, bpm: 108, rootMidi: 64, scale: [0, 2, 4, 6, 7, 9, 11], waveform: 'bright' },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a clean, original 16-bit PCM WAV track (22050 Hz mono) for demo playback.
 * Zero copyrighted samples: synthesized mathematically with chord pads, arpeggiated melody, and bass.
 */
function synthesizeThemeWav(theme: DemoTheme): Buffer {
  const sampleRate = 22050;
  const numSamples = theme.duration * sampleRate;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF / WAVE header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const beatSec = 60 / theme.bpm;
  const chordProgression = [0, 3, 4, 2];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatIndex = Math.floor(t / beatSec);
    const beatFrac = (t % beatSec) / beatSec;
    const barIndex = Math.floor(beatIndex / 4);
    const chordDeg = chordProgression[barIndex % chordProgression.length];

    const rootNote = theme.rootMidi + theme.scale[chordDeg % theme.scale.length];
    const thirdNote = theme.rootMidi + theme.scale[(chordDeg + 2) % theme.scale.length];
    const fifthNote = theme.rootMidi + theme.scale[(chordDeg + 4) % theme.scale.length];

    // Melody note steps twice per beat
    const stepIndex = Math.floor(t / (beatSec / 2));
    const stepFrac = (t % (beatSec / 2)) / (beatSec / 2);
    const melodyDegree = (stepIndex * 2 + (barIndex % 3)) % theme.scale.length;
    const melodyMidi = theme.rootMidi + 12 + theme.scale[melodyDegree];

    // Smooth ADSR-like envelope per note
    const melEnv = Math.exp(-stepFrac * 3.5) * Math.min(1, stepFrac * 18);
    const bassEnv = Math.exp(-beatFrac * 4.0) * Math.min(1, beatFrac * 24);

    // Pad chord
    const pad =
      0.16 * Math.sin(2 * Math.PI * midiToFreq(rootNote) * t) +
      0.12 * Math.sin(2 * Math.PI * midiToFreq(thirdNote) * t) +
      0.11 * Math.sin(2 * Math.PI * midiToFreq(fifthNote) * t);

    // Melody voice
    const melFreq = midiToFreq(melodyMidi);
    let melody = Math.sin(2 * Math.PI * melFreq * t);
    if (theme.waveform === 'bright') {
      melody = 0.75 * melody + 0.25 * Math.sin(2 * Math.PI * melFreq * 2 * t);
    } else if (theme.waveform === 'punchy') {
      melody = 0.7 * melody + 0.3 * Math.tanh(2 * Math.sin(2 * Math.PI * melFreq * t));
    }

    // Bass voice
    const bassFreq = midiToFreq(rootNote - 12);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.32;

    // Gentle soft kick pulse for party/action
    let pulse = 0;
    if (theme.waveform === 'punchy') {
      const kickEnv = Math.exp(-beatFrac * 18);
      const kickFreq = 55 + 75 * Math.exp(-beatFrac * 28);
      pulse = Math.sin(2 * Math.PI * kickFreq * beatFrac * beatSec) * kickEnv * 0.25;
    }

    // Fade in/out at track edges (0.5s)
    let edgeGain = 1;
    if (t < 0.5) edgeGain = t / 0.5;
    if (t > theme.duration - 0.5) edgeGain = Math.max(0, (theme.duration - t) / 0.5);

    const mixed = (pad + melody * melEnv * 0.34 + bass + pulse) * edgeGain;
    const clamped = Math.max(-0.95, Math.min(0.95, mixed));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  return buffer;
}

export async function ensureDemoAudioFiles(): Promise<Map<string, { url: string; duration: number }>> {
  await fs.promises.mkdir(DEMO_DIR, { recursive: true });
  const map = new Map<string, { url: string; duration: number }>();

  for (const theme of DEMO_THEMES) {
    const filename = `${theme.key}.wav`;
    const filePath = path.join(DEMO_DIR, filename);
    if (!fs.existsSync(filePath)) {
      const wav = synthesizeThemeWav(theme);
      await fs.promises.writeFile(filePath, wav);
    }
    map.set(theme.key, {
      url: `/demo-audio/${filename}`,
      duration: theme.duration,
    });
  }

  return map;
}

export function getDemoAudioDir(): string {
  return DEMO_DIR;
}
