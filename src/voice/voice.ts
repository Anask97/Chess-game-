/**
 * Voice API (contract). Speech is produced with the Web Speech API where
 * available, plus synthesized battle cries, and always respects the mute flag.
 * STUB: the implementation is provided by the battle-life module.
 */
export type VoiceRole = 'soldier' | 'knight' | 'priest' | 'king' | 'queen' | 'castellan' | 'dominion' | 'villager' | 'narrator';

export interface SpeakOptions {
  role?: VoiceRole;
  /** 0..1 */
  volume?: number;
  /** Drop this line if something is already being spoken (default true). */
  polite?: boolean;
}

export function speak(_text: string, _opts: SpeakOptions = {}): void {}
/** Wordless synthesized crowd sound: a cheer, a war cry, a groan, marching feet, a horn. */
export function shout(_kind: 'cheer' | 'warcry' | 'groan' | 'march' | 'horn' | 'jeer', _volume = 1): void {}
export function setVoiceMuted(_m: boolean): void {}
export function stopVoices(): void {}
