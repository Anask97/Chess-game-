/** What the army mutters on the march. Lines are chosen to fit where the column is and what it has seen. */
import { LOCATIONS } from '../campaign/worldData';
import type { LocationStatus } from '../campaign/types';
import { Biome, W, shortName, statusOf } from './core';

export interface BarkContext {
  moving: boolean;
  galloping: boolean;
  biome: Biome;
  night: boolean;
  dusk: boolean;
  wet: boolean;
  battlesWon: number;
  battlesLost: number;
  locations: Record<string, LocationStatus> | undefined;
  patrolNear: boolean;
}

const MARCH = [
  'My feet are killing me, sire.',
  'For Aurelia!',
  'Left, right, left... who taught the knights to count?',
  'Keep the line, lads. The King is watching.',
  'I joined for the glory. Nobody mentioned the walking.',
  'Mind the banner, it must not touch the mud.',
  'Is it true the Dread Lord never sleeps?',
  'One more hill. There is always one more hill.',
  'My spear is sharper than my wits, sire, and that suits me fine.',
  'They say every pawn carries a queen in his pack.',
  'Step lively! The Dominion will not wait for our blisters.',
  'When this is over I shall sleep for a week.',
  'Sing us a marching song, Aldric! No, not that one.',
];
const IDLE = [
  'A moment to breathe. Bless you, sire.',
  'Orders, my King?',
  'Quiet. Too quiet for my liking.',
  'Check your straps, lads. We ride again soon.',
  'My mother thinks I am a baker. Do not tell her.',
  'The horses need water, sire, and so do I.',
  'I could eat a whole roast boar.',
  'Sharpen your blades while the King thinks.',
];
const GALLOP = ['Sire! We have only two legs each!', 'Slow down, my King, the bishop is turning purple!', 'Run, you dogs, run! Keep up with the crown!', 'He rides like the wind itself.'];
const BIOME: Record<number, string[]> = {
  [Biome.Farm]: ['Good wheat this year. Worth dying for, that.', 'Smell that? Home. Fresh bread and cut hay.', 'These fields fed me as a boy, sire.', 'The farmers wave at us. Wave back, lads.'],
  [Biome.Meadow]: ['Open ground. A fine place for a charge.', 'No man\'s land. Keep your eyes on the tree line.', 'Flowers here, ash yonder. War is a strange gardener.'],
  [Biome.Forest]: ['I do not like these woods. The trees have eyes.', 'Stay close. The Blackwood swallows stragglers.', 'Something moved in the branches. Probably a deer. Probably.', 'Dark as a rook\'s cellar in here.'],
  [Biome.Moor]: ['Nothing grows on the moor but iron and misery.', 'Hear that? Hammers. The Dominion forges never rest.', 'This wind cuts through mail like a knife.'],
  [Biome.Ash]: ['Ash in my teeth, ash in my boots.', 'They burned it all. Every farm, every chapel.', 'Cover your mouths. The air is poison here.', 'The abbey bells rang for a hundred years. Now listen. Nothing.'],
  [Biome.Snow]: ['I cannot feel my toes, sire.', 'S-s-so cold. Even the knights are shivering.', 'The Pale Empress can keep her frozen mountain.', 'My breath freezes before it leaves my beard.'],
  [Biome.Volcanic]: ['The ground itself bleeds fire.', 'So this is the Dread Lord\'s garden. Charming.', 'Steady, lads. We have come too far to turn back.', 'The Black Throne. I never thought I would see it.'],
};
const NIGHT = ['Keep the torches high. Night belongs to the Dominion.', 'The stars are bright tonight. A good omen.', 'I would give my helmet for a campfire.', 'Stay awake, Tom. The dark has teeth.'];
const DUSK = ['Sun is going down, sire. Shall we make camp?', 'Red sky at evening. Blood by morning, my gran said.'];
const WET = ['My boots! Could we not have used the bridge, sire?', 'Cold water. Wakes a man right up.', 'Hold your spears high and your powder... well, we have no powder.'];
const VICTORY = ['Did you see them run? Ha!', 'Another banner for the King!', 'We are winning, lads. I can taste it.', 'They will sing of that battle in Sunspire.'];
const DEFEAT = ['We will pay them back for the last one, sire.', 'We have bled. Now it is their turn.'];
const PATROL = ['Riders, sire! Dominion colours!', 'Dominion scouts ahead. Shall we give them steel?', 'Black banners on the road. Shields up!'];

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
let last = '';

export function chooseBark(c: BarkContext): string {
  for (let tries = 0; tries < 6; tries++) {
    const line = roll(c);
    if (line !== last) {
      last = line;
      return line;
    }
  }
  return last;
}

function roll(c: BarkContext): string {
  const r = Math.random();
  if (c.patrolNear && r < 0.6) return pick(PATROL);
  if (c.wet && r < 0.7) return pick(WET);
  // a stronghold close by is worth a remark
  if (r < 0.32) {
    let best: (typeof LOCATIONS)[number] | null = null;
    let bd = 34;
    for (const l of LOCATIONS) {
      const d = Math.hypot(W.hero.x - l.pos[0], W.hero.z - l.pos[1]);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    if (best) {
      const st = statusOf(c.locations, best);
      const name = shortName(best);
      if (best.kind === 'capital') return pick(['Sunspire. No finer walls in all the world.', 'Home, lads! Mind your manners at the gate.', 'The golden spire. It still makes my chest swell.']);
      if (best.kind === 'village') return pick([`${name}. Good folk. They deserve our protection.`, `Think they would spare an ale in ${name}?`, `I have a cousin in ${name}. Owes me three crowns.`]);
      if (best.kind === 'shrine') return pick(['The Shrine of the Dawn. Hats off, lads.', 'Say a prayer, sire. It cannot hurt.']);
      if (st === 'conquered') return pick([`${name} flies our gold now. A fine sight.`, `We took ${name}. We can take the rest.`, `Remember the fight for ${name}? I still have the bruises.`]);
      if (st === 'locked') return pick([`${name}. We are not ready for that fight, sire.`, `That shadow over ${name} turns my stomach.`]);
      return pick([`There it is, sire. ${name}. Give the word.`, `Dominion smoke over ${name}...`, `${name} ahead. Check your blades.`]);
    }
  }
  if (c.night && r < 0.5) return pick(NIGHT);
  if (c.dusk && r < 0.45) return pick(DUSK);
  if (c.galloping && r < 0.62) return pick(GALLOP);
  if (c.battlesWon > 0 && r > 0.86) return pick(VICTORY);
  if (c.battlesLost > c.battlesWon && r > 0.93) return pick(DEFEAT);
  if (r > 0.52) return pick(BIOME[c.biome] ?? MARCH);
  if (c.biome === Biome.Ash || c.biome === Biome.Volcanic || c.biome === Biome.Moor) {
    if (r < 0.42) return 'Dominion smoke on the horizon...';
  }
  return pick(c.moving ? MARCH : IDLE);
}

export const TAUNTS = [
  'The little king rides alone! Seize him!',
  'Aurelian gold! Ride them down!',
  'Halt in the name of the Dread Lord!',
  'Your crown will hang from my saddle!',
  'Fresh meat for the Black Throne!',
  'No one crosses Dominion land and lives!',
];
export const GIVE_UP = ['Run, little king. We will meet again.', 'Bah. Let the coward flee.', 'Back to the road. He is not worth the horses.'];
