import type { CardId, PieceState, Side, Square } from './types';
import { regionOf } from './rules';

export const KINGDOM: Record<Side, string> = { w: 'Aurelia', b: 'the Obsidian Dominion' };
export const KINGDOM_CAP: Record<Side, string> = { w: 'Aurelia', b: 'The Obsidian Dominion' };
export const KINGDOM_SHORT: Record<Side, string> = { w: 'Aurelia', b: 'the Dominion' };

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** Who and what this battle is about, so the chronicle does not call every sergeant the Dread Lord. */
export interface BattleCtx {
  /** 'free' and the Black Throne are the war itself; everything else is one field among many. */
  scope: 'war' | 'story' | 'skirmish';
  /** Display name of the enemy commander. */
  commander: string;
  /** Name of the Dominion's king piece on this field (often the commander). */
  enemyKing: string;
  /** Place (story) or band (skirmish) the battle is named for. */
  title: string;
}

const midSentence = (name: string) => name.replace(/^The /, 'the ');
const sentenceStart = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export function openingLine(): string {
  return pick([
    'Under a bruised and burning sky, the banners of Aurelia and the Obsidian Dominion are raised upon the old battlefield. The war of thrones begins.',
    'The horns sound across the marble plain. Gold faces iron; neither side will yield. So begins the war.',
    'Crows gather on the ruined pillars, for they know what the dawn will bring. Aurelia and the Dominion march to war.',
  ]);
}

export function deathLine(victim: PieceState, killer: PieceState | null, sq: Square): string {
  const where = regionOf(sq, victim.color);
  if (victim.temp) {
    return victim.temp.kind === 'summon'
      ? `The ${victim.name.split(',')[0].toLowerCase()} dissolves into grave-mist ${where}.`
      : `A ${victim.name.split(' of ')[0].toLowerCase()} dies for coin ${where}.`;
  }
  const by = killer ? killer.short : 'the enemy';
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return pick([
    `${victim.short} falls ${where}, cut down by ${by}.`,
    `${victim.short} is slain ${where} by ${by}.`,
    `${victim.short} meets their end at the hands of ${by}, ${where}.`,
    `${cap(where)}, ${by} strikes down ${victim.short}.`,
    `${victim.short} breathes their last ${where}.`,
  ]);
}

export function firstBloodLine(killer: PieceState, victim: PieceState): string {
  return pick([
    `First blood! ${killer.name} draws it, and ${victim.short} is the first to fall.`,
    `The first blood of the war is spilled: ${victim.short} falls before ${killer.name}.`,
  ]);
}

export function checkLine(attacker: Side, ctx?: BattleCtx): string {
  const foe = ctx && ctx.scope !== 'war' ? midSentence(ctx.enemyKing) : 'the Dread Lord';
  const king = attacker === 'w' ? foe : 'the King of Aurelia';
  return pick([
    `${KINGDOM_CAP[attacker]} strikes at the throne itself — ${king} is in peril!`,
    `Steel glints a hand’s breadth from the crown. ${sentenceStart(king)} must flee or be shielded!`,
    `“To the king!” comes the cry — ${KINGDOM_SHORT[attacker]} has ${king} in check.`,
  ]);
}

export function castleLine(side: Side): string {
  return pick([
    `${KINGDOM_CAP[side]}’s king withdraws behind the tower walls, and the rook takes the field.`,
    `With a great grinding of stone, ${KINGDOM_SHORT[side]} castles — the throne is sheltered.`,
  ]);
}

export function promotionLine(p: PieceState): string {
  return `${p.short} reaches the far ranks alive and is crowned a queen of war!`;
}

export function cardLine(side: Side, card: CardId, detail: string): string {
  const k = KINGDOM_CAP[side];
  switch (card) {
    case 'ransom':
      return `${k} pays a king’s ransom in gold — ${detail} returns from the dead to the field!`;
    case 'ambush':
      return `From the tall grass, ${k === 'Aurelia' ? 'Aurelian' : 'Dominion'} sellswords spring an ambush at ${detail}!`;
    case 'fortify':
      return `${detail} raises a wall of shields; no blade shall touch them this turn.`;
    case 'rally':
      return `“For the banner!” — ${detail} charges headlong across the field!`;
    case 'firestorm':
      return `${k} calls down a firestorm! The heavens burn, and ${detail} is consumed by flame.`;
    case 'freeze':
      return `A killing frost sweeps over ${KINGDOM_SHORT[side === 'w' ? 'b' : 'w']}’s ranks. Their armies stand frozen in place!`;
    case 'summon':
      return `Old barrow-oaths are answered — a spectral knight rises for ${KINGDOM_SHORT[side]} at ${detail}.`;
    case 'teleport':
      return `Space folds like parchment: ${detail} vanishes in arcane fire and reappears across the field!`;
    case 'divine':
      return `The old gods hear ${KINGDOM_SHORT[side]}’s prayer. A divine shield descends upon its back rank.`;
  }
}

export function frozenSkipLine(side: Side): string {
  return `${KINGDOM_CAP[side]} stands locked in ice and loses its turn.`;
}

export function iceShatterLine(side: Side): string {
  return `The ice around ${KINGDOM_SHORT[side]} shatters — a king in peril cannot be held by frost.`;
}

export function vanishLine(p: PieceState): string {
  return p.temp?.kind === 'summon'
    ? `The binding fails; ${p.short} fades back into the barrows.`
    : `Their coin spent, ${p.short} slips away from the battle.`;
}

export function mateLine(winner: Side, ctx?: BattleCtx): string {
  if (ctx && ctx.scope !== 'war') {
    const commander = midSentence(ctx.commander);
    return winner === 'w'
      ? `Checkmate! ${sentenceStart(midSentence(ctx.enemyKing))} has nowhere left to stand, and the field belongs to Aurelia.`
      : `Checkmate. The King of Aurelia is hemmed in, and the horns sound the retreat. ${sentenceStart(commander)} keeps the field.`;
  }
  const lord = ctx ? midSentence(ctx.commander) : 'the Dread Lord';
  return winner === 'w'
    ? `Checkmate! ${sentenceStart(lord)} is surrounded and the Obsidian Dominion breaks. Aurelia stands victorious!`
    : 'Checkmate. The King of Aurelia kneels in the ash. The Obsidian Dominion claims the throne.';
}

/** The closing lines for one field of a longer war: nothing here ends the world. */
function localSaga(winner: Side | null, wFallen: number, bFallen: number, ctx: BattleCtx): string {
  const commander = sentenceStart(midSentence(ctx.commander));
  const dead = wFallen === 0 ? 'Not one name is added to the memorial wall.' : wFallen === 1 ? 'One name is added to the memorial wall.' : `${wFallen} names are added to the memorial wall.`;
  if (winner === null) {
    return pick([
      'Neither host could break the other. Both draw off at dusk, and the ground is still contested.',
      `The horns call both lines back. ${commander} still holds the ground, and Aurelia still means to take it.`,
    ]);
  }
  if (winner === 'w') {
    if (ctx.scope === 'skirmish') {
      return pick([
        `The ${ctx.title} are scattered and the road is open. ${commander} left ${bFallen} dead behind. ${dead}`,
        `${commander} quits the road with what is left of the ${ctx.title}. The host re-forms and rides on. ${dead}`,
      ]);
    }
    return pick([
      `${ctx.title} is taken. ${commander} yields the field, and the golden banner goes up before dusk. ${dead}`,
      `The golden banner flies over ${ctx.title}. The Dominion left ${bFallen} dead on the field, and the war moves north. ${dead}`,
    ]);
  }
  return pick([
    `The host falls back in good order. ${commander} holds the ground, for now.`,
    `Aurelia gives up the field, but not the war. ${commander} has won a day and nothing more.`,
  ]);
}

export function closingSaga(winner: Side | null, wFallen: number, bFallen: number, cards: number, ctx?: BattleCtx): string {
  if (ctx && ctx.scope !== 'war') return localSaga(winner, wFallen, bFallen, ctx);
  if (winner === null) {
    return pick([
      'Neither crown could break the other. The armies withdraw in exhausted silence, and the bards argue about it still.',
      'The war ends not in triumph but in stalemate — two kingdoms bleeding, neither willing to kneel.',
    ]);
  }
  const fallen = wFallen + bFallen;
  if (winner === 'w') {
    return pick([
      `The bells of Aurelia ring for seven days. ${fallen} souls fell upon the marble plain, and ${cards} times did fortune bend to gold and sorcery. Their names will be sung.`,
      `Dawn breaks golden over the battlefield. The Dominion’s banners burn, and Aurelia counts its ${wFallen} dead with honour.`,
    ]);
  }
  return pick([
    `Night falls over Aurelia, and it does not lift. The Dominion counts ${bFallen} dead and calls it a bargain.`,
    `Iron crowns replace gold ones. ${fallen} lay dead upon the field, and the songs of Aurelia are sung no more.`,
  ]);
}
