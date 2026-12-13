/** All sound is synthesised in code, so there are no audio files to download. */

export interface SoundSettings {
  effects: boolean;
  music: boolean;
}

export type SoundName =
  | 'join' | 'count' | 'go' | 'tag' | 'spawn' | 'collect' | 'ability' | 'shield' | 'effect' | 'blackout' | 'end';

const KEY = 'tag.sound';
let context: AudioContext | undefined;
let musicTimer: number | undefined;
let musicMap: string | undefined;

export const soundSettings: SoundSettings = { effects: true, music: true, ...load() };

function load(): Partial<SoundSettings> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>;
  } catch {
    return {};
  }
}

export function setSound(changes: Partial<SoundSettings>): void {
  Object.assign(soundSettings, changes);
  localStorage.setItem(KEY, JSON.stringify(soundSettings));
  if (changes.music !== undefined) playMusic(musicMap);
}

/** Browsers only allow audio after the player has tapped or pressed something. */
export function unlockSound(): void {
  const unlock = () => {
    context ??= new AudioContext();
    void context.resume();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function tone(from: number, to: number, seconds: number, type: OscillatorType, volume: number, delay = 0): void {
  if (!context || context.state !== 'running') return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  // Short fade in and out avoids clicks.
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}

const notes = (frequencies: number[], gap: number, type: OscillatorType, volume: number) =>
  frequencies.forEach((f, i) => tone(f, f, gap * 1.6, type, volume, i * gap));

const EFFECT_SOUNDS: Record<SoundName, () => void> = {
  join: () => notes([520, 780], 0.08, 'sine', 0.12),
  count: () => tone(440, 440, 0.15, 'square', 0.08),
  go: () => tone(880, 880, 0.35, 'square', 0.1),
  tag: () => {
    tone(700, 140, 0.25, 'sawtooth', 0.18);
    tone(180, 60, 0.2, 'square', 0.12);
  },
  spawn: () => notes([660, 990], 0.07, 'triangle', 0.1),
  collect: () => notes([523, 659, 784, 1047], 0.06, 'triangle', 0.14),
  ability: () => tone(300, 1200, 0.22, 'sine', 0.16),
  shield: () => notes([1200, 900], 0.08, 'sine', 0.18),
  effect: () => tone(520, 260, 0.3, 'triangle', 0.14),
  blackout: () => tone(220, 40, 1, 'sawtooth', 0.14),
  end: () => notes([784, 659, 523, 1047], 0.18, 'triangle', 0.16),
};

export function play(name: SoundName): void {
  if (soundSettings.effects) EFFECT_SOUNDS[name]();
}

/** A quiet repeating tune per arena: [root note, speed in ms]. */
const TUNES: Record<string, [number, number]> = {
  'haunted-mansion': [110, 520],
  'abandoned-carnival': [165, 320],
  'lost-jungle': [131, 420],
};
const PATTERN = [0, 7, 3, 10, 0, 12, 7, 5];

/** Starts the arena's music, or stops it when called without a map. */
export function playMusic(mapId?: string): void {
  window.clearInterval(musicTimer);
  musicMap = mapId;
  const tune = mapId ? TUNES[mapId] : undefined;
  if (!tune || !soundSettings.music) return;
  const [root, speed] = tune;
  let step = 0;
  musicTimer = window.setInterval(() => {
    const frequency = root * 2 ** (PATTERN[step % PATTERN.length]! / 12);
    tone(frequency * 2, frequency * 2, (speed / 1000) * 0.9, 'triangle', 0.035);
    if (step % 4 === 0) tone(root, root, (speed / 1000) * 3.5, 'sine', 0.05);
    step++;
  }, speed);
}
