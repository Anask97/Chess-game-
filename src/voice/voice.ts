/**
 * Voices of the war. Spoken lines use the Web Speech API where the browser
 * offers it; wordless army sounds (cheers, war cries, horns) are synthesised
 * and work everywhere. Everything here is best-effort and never throws.
 */
import { useGame } from '../store/gameStore';
import { CROWD_SOUNDS, playCrowd, warmCrowd, type CrowdSound } from './crowd';

export type VoiceRole = 'soldier' | 'knight' | 'priest' | 'king' | 'queen' | 'castellan' | 'dominion' | 'villager' | 'narrator';

export interface SpeakOptions {
  role?: VoiceRole;
  /** 0..1 */
  volume?: number;
  /** Drop this line if something is already being spoken (default true). */
  polite?: boolean;
}

interface RoleVoice {
  pitch: number;
  rate: number;
  gender: 'm' | 'f';
  /** Which of the matching voices to prefer, so roles do not all sound alike. */
  pick: number;
}

const ROLES: Record<VoiceRole, RoleVoice> = {
  king: { pitch: 0.55, rate: 0.82, gender: 'm', pick: 0 },
  queen: { pitch: 1.25, rate: 0.95, gender: 'f', pick: 0 },
  knight: { pitch: 0.9, rate: 1.08, gender: 'm', pick: 1 },
  priest: { pitch: 0.75, rate: 0.86, gender: 'm', pick: 2 },
  castellan: { pitch: 0.62, rate: 0.92, gender: 'm', pick: 1 },
  soldier: { pitch: 1.05, rate: 1.2, gender: 'm', pick: 2 },
  dominion: { pitch: 0.1, rate: 0.72, gender: 'm', pick: 0 },
  villager: { pitch: 1.15, rate: 1.02, gender: 'f', pick: 1 },
  narrator: { pitch: 0.95, rate: 0.9, gender: 'm', pick: 0 },
};

const FEMALE = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|hazel|susan|serena|kate|allison|ava|libby|sonia|aria|jenny|michelle|catherine|martha/i;
const MALE = /\bmale|\bman\b|daniel|david|alex|fred|george|oliver|arthur|ryan|thomas|james|mark|guy|rishi|gordon|aaron|albert|bruce|ralph|tom\b/i;

let muted = false;
let subscribed = false;
let voices: SpeechSynthesisVoice[] = [];
let voicesHooked = false;
const queue: { text: string; role: VoiceRole; volume: number }[] = [];
let speaking = false;
let watchdog: ReturnType<typeof setTimeout> | null = null;
/** Keep a reference so the utterance is not garbage-collected mid-sentence (a Chrome quirk). */
let current: SpeechSynthesisUtterance | null = null;

function synth(): SpeechSynthesis | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = window.speechSynthesis;
    if (!s || typeof s.speak !== 'function' || typeof window.SpeechSynthesisUtterance !== 'function') return null;
    return s;
  } catch {
    return null;
  }
}

function loadVoices() {
  const s = synth();
  if (!s) return;
  try {
    const all = s.getVoices() ?? [];
    const en = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
    voices = en.length ? en : all;
  } catch {
    voices = [];
  }
}

function hookVoices() {
  if (voicesHooked) return;
  voicesHooked = true;
  const s = synth();
  if (!s) return;
  loadVoices();
  try {
    s.addEventListener?.('voiceschanged', loadVoices);
  } catch {
    /* ignore */
  }
}

function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  try {
    muted = useGame.getState().muted;
    useGame.subscribe((s) => {
      if (s.muted !== muted) setVoiceMuted(s.muted);
    });
  } catch {
    /* the store is optional for the voice module */
  }
}

function voiceFor(role: VoiceRole): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices();
  if (!voices.length) return null;
  const want = ROLES[role];
  const score = (v: SpeechSynthesisVoice) => {
    let n = 0;
    const f = FEMALE.test(v.name);
    const m = MALE.test(v.name);
    if (want.gender === 'f' ? f : m) n += 6;
    else if (want.gender === 'f' ? m : f) n -= 6;
    if (/en[-_]GB/i.test(v.lang)) n += 3; // the realm speaks the King's English
    if (v.localService) n += 1;
    return n;
  };
  const ranked = [...voices].sort((a, b) => score(b) - score(a));
  const best = score(ranked[0]);
  const pool = ranked.filter((v) => score(v) >= best - 1);
  return pool[want.pick % pool.length] ?? ranked[0];
}

function done() {
  speaking = false;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  pump();
}

function pump() {
  if (speaking || muted) return;
  const s = synth();
  const next = queue.shift();
  if (!s || !next) return;
  try {
    const u = new window.SpeechSynthesisUtterance(next.text);
    const r = ROLES[next.role];
    const v = voiceFor(next.role);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else {
      u.lang = 'en-GB';
    }
    u.pitch = r.pitch;
    u.rate = r.rate;
    u.volume = Math.max(0, Math.min(1, next.volume));
    u.onend = done;
    u.onerror = done;
    speaking = true;
    current = u;
    // Some engines never fire onend (or are blocked without telling us): do not let the queue jam.
    watchdog = setTimeout(done, 2500 + next.text.length * 110);
    s.speak(u);
  } catch {
    speaking = false;
    current = null;
  }
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  try {
    ensureSubscribed();
    hookVoices();
    if (muted || !text || !synth()) return;
    const polite = opts.polite ?? true;
    if (polite && (speaking || queue.length > 0)) return;
    const line = { text: text.replace(/[“”"]/g, '').replace(/—/g, ', '), role: opts.role ?? 'narrator', volume: opts.volume ?? 0.9 };
    if (queue.length >= 2) queue.shift(); // newest news matters most
    queue.push(line);
    pump();
  } catch {
    /* never let a voice break the game */
  }
}

type ShoutKind = 'cheer' | 'warcry' | 'groan' | 'march' | 'horn' | 'jeer' | 'shields' | 'clash' | 'hooves';

/** Wordless synthesized crowd sound: a cheer, a war cry, a groan, marching feet, a horn. */
export function shout(kind: ShoutKind, volume = 1): void {
  try {
    ensureSubscribed();
    if (muted || !CROWD_SOUNDS.includes(kind as CrowdSound)) return;
    playCrowd(kind as CrowdSound, volume);
  } catch {
    /* ignore */
  }
}

/** Pre-build the army sounds so the first war cry does not hitch. */
export function warmVoices(): void {
  try {
    ensureSubscribed();
    hookVoices();
    warmCrowd();
  } catch {
    /* ignore */
  }
}

export function setVoiceMuted(m: boolean): void {
  muted = m;
  if (m) stopVoices();
}

export function stopVoices(): void {
  queue.length = 0;
  speaking = false;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  try {
    synth()?.cancel();
  } catch {
    /* ignore */
  }
}

/** Test hook: how many lines are waiting and whether one is being spoken. */
export function voiceStatus() {
  return { speaking, pending: queue.length, muted, voices: voices.length, available: !!synth(), current: current?.text ?? null };
}
