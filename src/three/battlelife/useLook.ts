import { useGame } from '../../store/gameStore';
import { LOOKS, type Look, type LookKey } from './themes';

/** The active battlefield theme key ('default' on the title screen and in free battles). */
export function useLookKey(): LookKey {
  const theme = useGame((s) => (s.phase === 'title' ? undefined : s.battle?.theme));
  return theme && theme in LOOKS ? theme : 'default';
}

export function useLook(): Look {
  return LOOKS[useLookKey()];
}
