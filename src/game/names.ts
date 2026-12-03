import type { PieceSymbol, Side } from './types';
import { shuffle } from './cards';

interface Identity {
  short: string;
  name: string;
  trait: string;
}

type Pool = Record<PieceSymbol, { names: string[]; traits: string[] }>;

const AURELIA: Pool = {
  k: {
    names: ['King Aldric|King Aldric the Steadfast', 'King Edmund|King Edmund the Lionhearted', 'King Osric|King Osric of the Golden Dawn'],
    traits: [
      'Has never once retreated from a field of battle.',
      'Wears the crown of nine kings and the scars of ten wars.',
      'Swore on his father’s tomb that Aurelia would not fall.',
    ],
  },
  q: {
    names: ['Queen Seraphine|Queen Seraphine the Radiant', 'Queen Alyssandra|Queen Alyssandra of the Sunspire', 'Queen Elinor|Queen Elinor the Lightbringer'],
    traits: [
      'Her blade is said to be blessed by the dawn itself.',
      'Commands the armies; the King merely approves.',
      'Has outlived three husbands and four sieges.',
    ],
  },
  b: {
    names: [
      'Bishop Anselm|Bishop Anselm of the Sunspire', 'Prelate Odran|Prelate Odran, the Lantern-Bearer',
      'Brother Cassius|Brother Cassius the Devout', 'Abbess Maren|Abbess Maren of the White Cloister',
      'Bishop Lucan|Bishop Lucan the Gilded',
    ],
    traits: [
      'Walks only on the diagonal, as the scriptures command.',
      'Blesses every arrow before it flies.',
      'Once talked a dragon into a lengthy nap.',
      'Carries a reliquary holding a saint’s left thumb.',
      'Preaches mercy and practises the mace.',
    ],
  },
  n: {
    names: [
      'Sir Kael|Sir Kael, the Unbroken', 'Dame Elowen|Dame Elowen of the Silver Vale', 'Sir Gareth|Sir Gareth Lionsbane',
      'Sir Tristan|Sir Tristan the Bold', 'Dame Isolde|Dame Isolde Brightspear', 'Sir Roland|Sir Roland of the Long Ride',
    ],
    traits: [
      'Rode through the fires of Harrowmere and laughed.',
      'Her horse, Dawnmane, has bitten three generals.',
      'Has never lost a joust, or a drinking contest.',
      'Fights to win back his family’s stolen name.',
      'Vowed silence until the Dominion is broken.',
      'Can leap a castle moat in full plate.',
    ],
  },
  r: {
    names: [
      'Castellan Bram|Castellan Bram of Highwall', 'Warden Hesta|Warden Hesta of the Dawn Gate',
      'Castellan Orwin|Castellan Orwin, the Stone Oath', 'Warden Thessaly|Warden Thessaly of Goldkeep',
    ],
    traits: [
      'His tower has stood four hundred years. So, it seems, has he.',
      'Keeps the gate keys around her neck and an axe in her hand.',
      'Built his own tower, stone by stone, after the last war.',
      'No siege engine has ever breached her walls.',
    ],
  },
  p: {
    names: [
      "Toma|Toma, a farmer's son", "Wren|Wren, the miller's daughter", 'Old Hob|Old Hob, a veteran of three wars',
      'Pell|Pell, who joined for the bread', "Ansel|Ansel, a blacksmith's apprentice", 'Mira|Mira, a shepherdess with a sling',
      'Cob|Cob, the tavern brawler', 'Jory|Jory, barely sixteen', 'Bertram|Bertram, a former monk',
      'Lise|Lise, the fletcher', 'Dunstan|Dunstan, a stonecutter', 'Edda|Edda, a widow seeking vengeance',
      'Rafe|Rafe, a reformed poacher', 'Gilly|Gilly, the drummer girl',
    ],
    traits: [
      'Dreams of seeing the sea before he dies.',
      'Carries a lock of hair from someone waiting at home.',
      'Has sharpened the same rusty spear for eleven years.',
      'Believes the Queen once smiled at them personally.',
      'Sings off-key to keep the others brave.',
      'Owes the quartermaster four silver and intends to survive.',
      'Swears they will be a knight one day.',
      'Has a lucky turnip. Do not ask about the turnip.',
      'Writes letters home that never get sent.',
      'Once saw a wolf and did not run.',
      'Is only here because the tax collector said so.',
      'Hums hymns while marching.',
      'Keeps a small wooden horse carved by their father.',
      'Has never held a sword before last Tuesday.',
    ],
  },
};

const OBSIDIAN: Pool = {
  k: {
    names: ['Lord Vorhaal|Dread Lord Vorhaal', 'King Malgrave|King Malgrave the Undying', 'Lord Thrax|Lord Thrax of the Black Throne'],
    traits: [
      'Has not been seen to blink in forty years.',
      'Ate his own crown-rival at the coronation feast.',
      'His shadow moves a moment after he does.',
    ],
  },
  q: {
    names: ['Empress Morgath|Morgath, the Pale Empress', 'Queen Vessaria|Queen Vessaria of Thorns', 'Queen Ysolde|Ysolde the Hollow Crown'],
    traits: [
      'Speaks only in whispers; armies kneel anyway.',
      'Her laughter has ended more wars than her blade.',
      'Collects the rings of fallen queens.',
    ],
  },
  b: {
    names: [
      'Hierophant Skarn|Hierophant Skarn of the Ashen Rite', 'Abbot Mordecai|Abbot Mordecai the Hollow',
      'Cardinal Vex|Cardinal Vex, the Smiling Knife', 'Seer Olgrith|Seer Olgrith of the Blind Eye',
      'Priest Kazimir|Priest Kazimir of Cinders',
    ],
    traits: [
      'Reads the future in entrails. Usually his enemies’.',
      'Has preached a three-day sermon without blinking.',
      'Keeps a choir of the condemned for special occasions.',
      'Sees nothing, yet never misses.',
      'Burns incense made from captured banners.',
    ],
  },
  n: {
    names: [
      'Sir Draven|Sir Draven Blackthorn', 'Dame Nyx|Dame Nyx of the Ninth Pyre', 'Sir Corvus|Sir Corvus the Faithless',
      'Lord Gorrath|Lord Gorrath Ironmaw', 'Dame Severa|Dame Severa the Grim', 'Sir Malek|Sir Malek of the Ashfields',
    ],
    traits: [
      'His warhorse breathes smoke and was never foaled.',
      'Has betrayed three kings and intends to make it four.',
      'Carries the skull of her first rival on her saddle.',
      'Took an oath of cruelty and keeps it faithfully.',
      'Fights in total silence, even when wounded.',
      'Rides through the night and never seems to sleep.',
    ],
  },
  r: {
    names: [
      'Grimward|Grimward, the Iron Bastion', 'Warden Ulric|Warden Ulric of the Black Keep',
      'Castellan Vor|Castellan Vor of the Weeping Tower', 'Warden Sable|Warden Sable of Ironmoor',
    ],
    traits: [
      'Its walls are mortared with ground bone.',
      'Has thrown more prisoners from the battlements than he can count.',
      'They say the tower screams on moonless nights.',
      'Never opens the gate. Not even for allies.',
    ],
  },
  p: {
    names: [
      'Grub|Grub, a pit-born conscript', 'Sela|Sela, a debt-slave', 'Varn|Varn, a deserter given a second chance',
      'Kesh|Kesh, the gravedigger', 'Mott|Mott, the one-eyed', "Ilsa|Ilsa, a bandit's widow",
      'Brakk|Brakk, a mine slave', 'Tull|Tull, who cannot remember his home', 'Hask|Hask, a cutthroat',
      'Dagna|Dagna, the tanner', 'Fenn|Fenn, a poacher', 'Orrin|Orrin, a broken squire',
      'Scab|Scab, the rat-catcher', 'Yara|Yara, branded a witch',
    ],
    traits: [
      'Fights because the alternative is the mines.',
      'Was promised land. Will probably get a grave.',
      'Hasn’t eaten a hot meal in a month.',
      'Prays to no god at all.',
      'Keeps a list of every officer who whipped him.',
      'Sharpens their blade on gravestones.',
      'Is secretly terrified of horses.',
      'Talks to the crows, and the crows answer.',
      'Would happily switch sides for a pair of boots.',
      'Lost three brothers to this war.',
      'Was told the Aurelians eat children. Believes it.',
      'Laughs at funerals.',
      'Has a mother waiting in a village that no longer exists.',
      'Counts the dead each night, out loud.',
    ],
  },
};

/** Build a lazy identity dealer for one kingdom: each call yields a unique character. */
export function makeDealer(side: Side) {
  const pool = side === 'w' ? AURELIA : OBSIDIAN;
  const queues = {} as Record<PieceSymbol, { names: string[]; traits: string[] }>;
  (Object.keys(pool) as PieceSymbol[]).forEach((k) => {
    queues[k] = { names: shuffle(pool[k].names), traits: shuffle(pool[k].traits) };
  });
  const counters: Record<string, number> = {};
  return (type: PieceSymbol): Identity => {
    const q = queues[type];
    counters[type] = (counters[type] ?? 0) + 1;
    const raw = q.names.length ? q.names.pop()! : `Nameless|A nameless ${type === 'p' ? 'soldier' : 'champion'}`;
    const trait = q.traits.length ? q.traits.pop()! : 'History will not remember them. The war will.';
    const [short, name] = raw.split('|');
    return { short, name, trait };
  };
}

const SELLSWORDS = ['Hired blade', 'Sellsword', 'Hedge-knight’s man', 'Mercenary', 'Freelance spear'];
const SPECTRES = ['Spectral knight', 'Barrow-knight', 'Oathbound shade', 'Phantom rider'];

export function tempIdentity(kind: 'ambush' | 'summon', side: Side): Identity {
  if (kind === 'ambush') {
    const s = SELLSWORDS[Math.floor(Math.random() * SELLSWORDS.length)];
    return {
      short: `the ${s.toLowerCase()}`,
      name: `${s} of ${side === 'w' ? 'Aurelia' : 'the Dominion'}`,
      trait: 'Paid in advance. Will vanish when the coin runs out.',
    };
  }
  const s = SPECTRES[Math.floor(Math.random() * SPECTRES.length)];
  return {
    short: `the ${s.toLowerCase()}`,
    name: `${s}, conjured`,
    trait: 'Bound by an old oath; the binding frays with every turn.',
  };
}
