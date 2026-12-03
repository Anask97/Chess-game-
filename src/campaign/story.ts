/**
 * The saga "War of Thrones": six strongholds, six chapters, one war.
 * Pure data plus a few resolvers; the campaign store decides when each piece plays.
 *
 * Text may contain the tokens {king} and {queen}; the store replaces them with
 * the names of the player's own King and Queen from the veteran roster.
 */
import type { CardId } from '../game/types';
import type { BattleConfig, BattleTheme, DialogueLine, DialogueScene, Identity, LocationStatus, UpgradeDef, UpgradeId } from './types';
import { LOCATIONS, PATROLS } from './worldData';

// ------------------------------------------------------------------ speakers

type Line = DialogueLine;
const KING = (text: string): Line => ({ speaker: '{king}', side: 'aurelia', portrait: '♔', text });
const BRAN = (text: string): Line => ({ speaker: 'Marshal Brannoch', side: 'aurelia', portrait: '♘', text });
const WREN = (text: string): Line => ({ speaker: 'Sister Wren', side: 'aurelia', portrait: '♗', text });
const foe = (speaker: string, portrait: string) => (text: string): Line => ({ speaker, side: 'dominion', portrait, text });
const folk = (speaker: string, portrait: string) => (text: string): Line => ({ speaker, side: 'neutral', portrait, text });

const SKARN = foe('Captain Skarn', '♜');
const VESSA = foe('Huntmaster Vessa', '♞');
const DORN = foe('Forgemaster Dorn', '♜');
const MALACHAR = foe('Prelate Malachar', '♝');
const YSOLDE = foe('The Pale Empress', '♛');
const MORVANE = foe('Dread Lord Morvane', '♚');
const TOBIN = folk('Old Tobin', '❦');
const MAERA = folk('Maera', '≈');
const HERMIT = folk('The Dawn Hermit', '☼');
const VARR = folk('Varr', '⚑');
const RAIDER = (name: string) => foe(name, '♟');

/** Voice role for a speaker (see src/voice/voice.ts). */
export function voiceRoleFor(line: DialogueLine): 'king' | 'knight' | 'narrator' | 'dominion' | 'villager' | 'priest' | 'queen' {
  if (line.side === 'dominion') return 'dominion';
  if (line.speaker === 'Sister Wren') return 'narrator';
  if (line.speaker === 'Marshal Brannoch') return 'knight';
  if (line.speaker === 'The Dawn Hermit') return 'priest';
  if (line.side === 'neutral') return 'villager';
  return 'king';
}

// ------------------------------------------------------------------ chapters

export interface StoryChapter {
  locationId: string;
  chapter: number;
  title: string;
  commander: string;
  commanderTitle: string;
  /** Shown in the attack briefing. */
  briefing: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  difficultyLabel: string;
  enemyForce: string;
  reward: number;
  renown: number;
  intro: Line[];
  victory: Line[];
  defeat: string;
  /** Journal entry once the stronghold has fallen. */
  summary: string;
  battle: {
    fen?: string;
    aiDepth: 1 | 2 | 3;
    aiTimeMs?: number;
    enemyCards: boolean;
    playerStartGold: number;
    enemyStartGold: number;
    chronicle: string;
    /** Named Dominion pieces, keyed like the roster ("bke8"). */
    enemyRoster: Record<string, Identity>;
  };
}

const W_HOME = 'PPPPPPPP/RNBQKBNR';

export const CHAPTERS: StoryChapter[] = [
  {
    locationId: 'thornfield',
    chapter: 1,
    title: 'The Toll at Thornfield',
    commander: 'Captain Skarn',
    commanderTitle: 'the Toll-Taker',
    briefing:
      'A raiding camp on your own bridge. Skarn commands half a company: no queen, a single tower and a thin line of spears. He does not use sorcery. A fair first field for a new host.',
    difficulty: 1,
    difficultyLabel: 'A green garrison',
    enemyForce: 'No queen · one rook · five pawns',
    reward: 40,
    renown: 1,
    intro: [
      SKARN('Halt! The toll is two crowns a head, four for horses, ten for kings. I do not make the prices. Well. I do.'),
      KING('You are standing on my bridge, Captain.'),
      SKARN('It was yours. The Dread Lord’s ledger says it is mine now, and I am very careful with ledgers.'),
      BRAN('He has no queen and half a company, Majesty. This is a toll booth with spears. Good ground to blood the new recruits.'),
      SKARN('Half a company is plenty for a king who has never fought. Spearmen! Make a note: one crown, slightly used.'),
      WREN('Thornfield Crossing, the first day. The Captain is counting us. I do not think he has counted high enough.'),
    ],
    victory: [
      SKARN('Mercy! Mercy, and I will tell you what the ledger says. Our iron comes from Ironmoor, in the east. The scouts who guide our raids nest in Blackwood, to the west. Break either and the other limps.'),
      BRAN('Two roads, then. Blackwood Fort through the old forest, or the Ironmoor Mines across the moor. Both must fall before we can strike deeper.'),
      KING('And the toll, Captain?'),
      SKARN('Waived. Indefinitely.'),
      WREN('The bridge at Thornfield is Aurelian again. The Captain was last seen walking north, still adding figures under his breath.'),
    ],
    defeat: 'Skarn adds your banner to his ledger, under “assets”. The bridge still stands, and so do you. Gather the host and come again.',
    summary:
      'Captain Skarn the Toll-Taker charged Aurelians two crowns a head to cross their own bridge. The King paid him in steel. Under questioning, Skarn gave up the Dominion’s two supports: the scouts of Blackwood and the iron of Ironmoor.',
    battle: {
      fen: `1nb1kbnr/1pp1pp1p/8/8/8/8/${W_HOME} w KQk - 0 1`,
      aiDepth: 1,
      enemyCards: false,
      playerStartGold: 8,
      enemyStartGold: 0,
      chronicle: 'At Thornfield Crossing the Toll-Taker counts his spears twice and still comes up short.',
      enemyRoster: {
        bke8: { short: 'Captain Skarn', name: 'Captain Skarn, the Toll-Taker', trait: 'Charges his own soldiers for their rations, with interest.' },
      },
    },
  },
  {
    locationId: 'blackwood',
    chapter: 2,
    title: 'The Hunt in Blackwood',
    commander: 'Huntmaster Vessa',
    commanderTitle: 'of the Blackwood',
    briefing:
      'A palisade fort deep in the old forest. Vessa has her whole hunting party but no queen; her mistress keeps the best blades at Frostgate. Her knights know every root. She fights with cards and cunning.',
    difficulty: 2,
    difficultyLabel: 'Cunning, but outnumbered',
    enemyForce: 'Full army without a queen',
    reward: 55,
    renown: 2,
    intro: [
      VESSA('There you are. I have tracked you since the bridge, little king. You ride heavy in the saddle and you look back too often.'),
      KING('You could have loosed an arrow at any time, Huntmaster. Why did you not?'),
      VESSA('A hunter does not shoot the stag on the road. She waits until it walks into the wood of its own will. And here you are.'),
      BRAN('She has no queen on the field, Majesty. Do not let that make you careless. Her riders know these trees better than we know our own halls.'),
      VESSA('The old bear talks sense. I remember your scent too, Marshal. You came through this wood thirty years ago behind a golden banner. Where is the man who carried it?'),
      BRAN('Dead.'),
      VESSA('Is he. Sound the horns.'),
    ],
    victory: [
      VESSA('Well hunted. I yield the wood. You have earned one true thing from me, king, so listen.'),
      VESSA('The Empress at Frostgate is not what your songs say. She does not guard the pass to keep you out. Ask her what she is keeping in.'),
      KING('Marshal. What did she mean, about the man with the golden banner?'),
      BRAN('Lord Marshal Morvane. He led us north in the last war. We won it. He did not come home. That is all there is.'),
      WREN('Blackwood Fort has fallen, and the road to Frostgate Keep lies open. The Marshal has said “that is all there is” four times today. I am keeping count.'),
    ],
    defeat: 'Vessa lets you go. “A stag that escapes once runs better the second time,” she calls after you. The forest closes behind the host.',
    summary:
      'Huntmaster Vessa had stalked the host since the bridge and chose to fight among her own trees. She lost the wood and paid her debt with a riddle: the Pale Empress guards Frostgate to keep something in, not to keep Aurelia out. She also remembered a golden banner the Marshal would rather forget.',
    battle: {
      fen: `rnb1kbnr/pppppppp/8/8/8/8/${W_HOME} w KQkq - 0 1`,
      aiDepth: 1,
      enemyCards: true,
      playerStartGold: 5,
      enemyStartGold: 3,
      chronicle: 'Horns sound among the black pines. The Huntmaster has chosen her ground, and it is all roots and shadow.',
      enemyRoster: {
        bke8: { short: 'Huntmaster Vessa', name: 'Huntmaster Vessa of the Blackwood', trait: 'Has never loosed an arrow she did not afterwards retrieve.' },
      },
    },
  },
  {
    locationId: 'ironmoor',
    chapter: 3,
    title: 'The Quota at Ironmoor',
    commander: 'Forgemaster Dorn',
    commanderTitle: 'of the Ironmoor Forges',
    briefing:
      'The Dominion’s forges, worked by chained crews. Dorn has stripped a tower and a squadron of horse to guard the shafts, so one flank is thin. But these are drilled soldiers who think a move ahead.',
    difficulty: 3,
    difficultyLabel: 'Drilled soldiers',
    enemyForce: 'Missing a rook and a knight · thinks ahead',
    reward: 70,
    renown: 2,
    intro: [
      DORN('Mind the slag, Majesty. I would offer you a seat, but everything here is either hot or chained down. Including the workers.'),
      KING('Those are Aurelian miners in your pits, Forgemaster.'),
      DORN('Some. Some are Dominion debtors. The ore does not ask. I have a quota of ten thousand iron bands a season, and no idea what a throne needs with them.'),
      WREN('Bands? Not blades?'),
      DORN('Bands. Rivets. Chain. Enough to hold a mountain still. I stopped asking. Men who ask are sent to the Abbey to be prayed over.'),
      BRAN('He has pulled a tower and his cavalry back to guard the shafts. His line is thin on one flank. But these are not toll-takers, Majesty. They will see your next move coming.'),
      DORN('Nothing personal in this. I have a quota. Form up!'),
    ],
    victory: [
      DORN('That is that, then. Strike the chains off the pit crews. All of them, yours and ours. I will not have it said I kept a man down a hole after the battle was lost.'),
      KING('You could come south, Forgemaster. Aurelia needs smiths.'),
      DORN('Maybe, when it is done. Go to the Ashen Abbey, north of here. Prelate Malachar takes my iron and my awkward questions. He chants over both, day and night, and he never stops. Ask yourself what happens if he does.'),
      WREN('The Ashen Abbey. I took my vows there, Majesty, before the Dominion burned it. I should like to see who is singing in my choir.'),
    ],
    defeat: 'Dorn has your wounded carried clear of the slag before he reports the victory. “Quota is quota,” he says, not unkindly. The forges burn on.',
    summary:
      'Forgemaster Dorn made no swords. His quota was iron bands and chain, ten thousand a season, bound for the Black Throne. When his line broke he freed every miner in the pits, Aurelian and Dominion alike, and pointed the King north to the Ashen Abbey.',
    battle: {
      fen: `2bqkbnr/pppppppp/8/8/8/8/${W_HOME} w KQk - 0 1`,
      aiDepth: 2,
      enemyCards: true,
      playerStartGold: 4,
      enemyStartGold: 3,
      chronicle: 'Smoke stands over Ironmoor like a second sky. The forge crews watch from their chains as the lines form.',
      enemyRoster: {
        bke8: { short: 'Forgemaster Dorn', name: 'Forgemaster Dorn of Ironmoor', trait: 'Has met every quota for twenty years and hated each one.' },
        bqd8: { short: 'Overseer Brenna', name: 'Lady Overseer Brenna of the Deep Shafts', trait: 'Counts the pit crews down at dawn and up at dusk. The numbers rarely match.' },
      },
    },
  },
  {
    locationId: 'abbey',
    chapter: 4,
    title: 'The Litany of the Ashen Abbey',
    commander: 'Prelate Malachar',
    commanderTitle: 'Voice of the Litany',
    briefing:
      'A burned cloister where the chanting never stops. Malachar fields a full host and a war chest heavy with tithes, so expect his sorcery early. There are no weak flanks here.',
    difficulty: 4,
    difficultyLabel: 'A full host, rich in sorcery',
    enemyForce: 'Full army · a war chest of tithes',
    reward: 85,
    renown: 3,
    intro: [
      MALACHAR('Hush. Hush. You are walking in on the nine-thousandth night of the litany, and you are flat.'),
      WREN('This was the Cloister of the White Dawn. I swept that floor as a novice. You burned our books, Prelate.'),
      MALACHAR('We burned what was not needed, little sister. The litany is needed. It keeps him seated. It keeps him himself. You of all people should thank us. He was yours first.'),
      KING('Whose first? Speak plainly.'),
      MALACHAR('Ask your Marshal who taught the Dread Lord to hold a sword. No? He is looking at his boots. Then ask the Throne. It answers everyone, in the end.'),
      BRAN('He has his whole host and a full treasury, Majesty. His sorcery will come early. Silence the choir first. Then we talk.'),
      MALACHAR('Choir! The kyrie of knives, from the top.'),
    ],
    victory: [
      MALACHAR('The litany has stopped. Do you hear it? No. That is the point. Nothing is holding him now but habit.'),
      KING('Brannoch. No more boots. Who sits on the Black Throne?'),
      BRAN('Morvane. Lord Marshal Morvane of Aurelia. We took that hall thirty years ago, he and I. He was tired. He sat down in the only chair in the room. He never got up, and by morning the Dominion was kneeling to him.'),
      WREN('That is not in any chronicle. I would know. I wrote them.'),
      BRAN('I told the old king he died in the breach. The old king told you. That is how a lie gets into a chronicle, Sister.'),
      WREN('The Ashen Abbey is ours, and my choir is silent. The Throne does not have a master. It has an occupant. This time I am writing it down.'),
    ],
    defeat: 'The chanting swells until the host cannot hear its own orders. Malachar does not pursue; he has a litany to finish. Regroup beyond the ash line.',
    summary:
      'Prelate Malachar’s endless litany was never worship. It was a leash, keeping the Dread Lord “seated, and himself”. With the choir silenced the Marshal finally confessed: the lord of the Black Throne is Morvane, once Lord Marshal of Aurelia, who won the last war and sat down to rest.',
    battle: {
      aiDepth: 2,
      enemyCards: true,
      playerStartGold: 4,
      enemyStartGold: 8,
      chronicle: 'Ash drifts through the broken nave. Somewhere beneath the chanting, a bell that has no rope begins to toll.',
      enemyRoster: {
        bke8: { short: 'Prelate Malachar', name: 'Prelate Malachar, Voice of the Litany', trait: 'Has not stopped chanting in twenty-four years, including now.' },
        bqd8: { short: 'Mother Ilvane', name: 'Mother Cantor Ilvane, First Voice of the Choir', trait: 'Carries the litany alone whenever the Prelate must draw breath.' },
      },
    },
  },
  {
    locationId: 'frostgate',
    chapter: 5,
    title: 'The Empress of Frostgate',
    commander: 'The Pale Empress Ysolde',
    commanderTitle: 'Lady of the Pass',
    briefing:
      'The mountain gate of the Dominion, held by the Pale Court. Ysolde takes the field herself with a full army and a deep treasury. She has had thirty winters to study how southern kings fight.',
    difficulty: 4,
    difficultyLabel: 'The Pale Court in full',
    enemyForce: 'Full army · a deep treasury',
    reward: 100,
    renown: 3,
    intro: [
      YSOLDE('Close the gate behind you, nephew. You are letting the cold out.'),
      KING('Nephew?'),
      YSOLDE('Princess Ysolde of Aurelia. Your father’s sister. Sent north at sixteen to marry a Dominion king and buy a peace. Did no one tell you? No. No one wrote, either. Thirty winters, and not one letter.'),
      BRAN('Highness. We were told the fever took you in the first year.'),
      YSOLDE('You were told a great many convenient things, Brannoch. I lived. I learned. I have seen what the Black Throne does to whoever takes it, and I have held this pass so that no one from the south would ever reach it again.'),
      KING('Then stand aside, aunt, and let me end it.'),
      YSOLDE('Every one of them said “end it”. I will stop you here, in the snow, where you can still be buried as yourself. Guards of the Pale Court, take the field.'),
    ],
    victory: [
      YSOLDE('So. You have your father’s stubbornness and someone else’s skill. I yield, nephew. Frostgate is yours.'),
      KING('Come home, aunt. There is a room in Sunspire that was always yours.'),
      YSOLDE('Perhaps, when there is a home to come to. Hear me first. The Throne is not a seat of power. It is a hunger with armrests. Whoever defeats its lord is offered the chair, and it is always offered kindly.'),
      YSOLDE('When it is offered, you will be more tired than you have ever been. Do not sit down. Promise me.'),
      KING('I promise.'),
      WREN('Frostgate Keep has opened its gate. The Pale Empress asks me to record that she surrendered to family, and not to Aurelia. I have done so.'),
    ],
    defeat: 'The Empress has your banners returned, folded. “Go home, nephew,” says the note. “I will not ask a third time.” She has not asked a second time yet.',
    summary:
      'The Pale Empress proved to be Ysolde of Aurelia, the King’s own aunt, sent north as a peace-bride and forgotten. She held Frostgate for thirty winters to keep southern kings away from the Black Throne. Beaten, she yielded to family and left a single instruction: when the chair is offered, do not sit.',
    battle: {
      aiDepth: 2,
      enemyCards: true,
      playerStartGold: 4,
      enemyStartGold: 10,
      chronicle: 'Snow falls straight down in the windless pass. The Pale Court takes the field without a sound.',
      enemyRoster: {
        bqd8: { short: 'Empress Ysolde', name: 'Ysolde, the Pale Empress', trait: 'Wrote home every year for a decade. Kept the letters when no one answered.' },
        bke8: { short: 'King Halvard', name: 'King Halvard the Silent', trait: 'Her husband. He has not spoken, or been asked to, in eleven years.' },
      },
    },
  },
  {
    locationId: 'throne',
    chapter: 6,
    title: 'The Black Throne',
    commander: 'Dread Lord Morvane',
    commanderTitle: 'once Lord Marshal of Aurelia',
    briefing:
      'The heart of the Dominion. Morvane was the finest commander Aurelia ever made, and the Throne will not let him hold anything back: a full army, the whole treasury, and three moves of foresight. Bring everything.',
    difficulty: 5,
    difficultyLabel: 'The Dread Lord himself',
    enemyForce: 'Full army · the whole treasury · sees deepest',
    reward: 150,
    renown: 5,
    intro: [
      MORVANE('Brannoch. You got old.'),
      BRAN('You did not, my lord. That is the horror of it.'),
      MORVANE('And this is the new king. You have your grandfather’s jaw. I carried his banner into this hall, did they tell you? Gold on white. I only meant to sit a moment.'),
      KING('Lord Marshal Morvane. Aurelia thanks you for your service. Stand up, and come home.'),
      MORVANE('I have tried. Thirty years I have tried. The chair wants a war, so I give it one, and in return it lets me keep my name. If you would free me you must beat me with everything I have. I cannot hold back. It will not let me.'),
      BRAN('Majesty, this is the best soldier I ever knew, with the whole strength of the Dominion behind him. Everything we have learned since Thornfield, we need now.'),
      MORVANE('Dominion, to arms. And {king}: if you win, it will offer you the chair. For pity’s sake, do better than I did.'),
    ],
    victory: [
      MORVANE('There. There it is. I can feel my legs. Brannoch, help me up. I have been meaning to stand since before this child was born.'),
      BRAN('I have you, my lord. I have you.'),
      WREN('The Throne spoke then. I will not write what it said, only that it was gentle, and reasonable, and that the King was very tired.'),
      KING('No. Marshal, your hammer. We came to end a war, not to inherit one.'),
      WREN('It took eleven blows. The Black Throne is gravel, and the sun came up over the Dominion for the first time in my chronicle.'),
    ],
    defeat: 'Morvane watches the host withdraw and does not give chase. “Again,” he says, almost pleading. “Come again. You were close.”',
    summary:
      'Morvane fought with everything the Throne had, because it would not let him do otherwise, and begged the King to win. When the chair was offered, gently, to a very tired victor, {king} asked for a hammer instead. It took eleven blows.',
    battle: {
      aiDepth: 3,
      aiTimeMs: 1500,
      enemyCards: true,
      playerStartGold: 5,
      enemyStartGold: 12,
      chronicle: 'The doors of the black hall stand open. On the far side of the field a man in a tall chair raises one hand, and an army answers.',
      enemyRoster: {
        bke8: { short: 'Lord Morvane', name: 'Dread Lord Morvane, once of Aurelia', trait: 'Under the black paint, his banner is still gold on white.' },
        bqd8: { short: 'Seneschal Orsolya', name: 'Seneschal Orsolya, Keeper of the Black Hall', trait: 'Has served four lords of the Throne and expects to serve a fifth.' },
      },
    },
  },
];

export const CHAPTER_BY_LOCATION: Record<string, StoryChapter> = Object.fromEntries(CHAPTERS.map((c) => [c.locationId, c]));

/** Act titles by number of strongholds taken (index 0 = none yet). */
export const ACT_TITLES = [
  'The Border Burns',
  'Two Roads North',
  'Iron and Timber',
  'The Deep Dominion',
  'The Last Gate',
  'The Black Throne',
  'The Long Dawn',
];

const THEME: Record<string, BattleTheme> = Object.fromEntries(LOCATIONS.map((l) => [l.id, l.theme]));

/** BattleConfig for a stronghold (campaign bonuses are layered on by the store). */
export function storyBattle(locationId: string): BattleConfig | null {
  const ch = CHAPTER_BY_LOCATION[locationId];
  const loc = LOCATIONS.find((l) => l.id === locationId);
  if (!ch || !loc) return null;
  return {
    id: `story_${locationId}`,
    kind: 'story',
    title: loc.name.replace(/^The /, ''),
    subtitle: ch.title,
    enemyCommander: ch.commander,
    fen: ch.battle.fen,
    aiDepth: ch.battle.aiDepth,
    aiTimeMs: ch.battle.aiTimeMs,
    enemyCards: ch.battle.enemyCards,
    playerStartGold: ch.battle.playerStartGold,
    enemyStartGold: ch.battle.enemyStartGold,
    theme: THEME[locationId] ?? 'plains',
    intro: ch.battle.chronicle,
    roster: { ...ch.battle.enemyRoster },
    sourceId: locationId,
    reward: ch.reward,
  };
}

// ------------------------------------------------------------------ skirmishes

interface SkirmishDef {
  fen: string;
  aiDepth: 1 | 2 | 3;
  enemyCards: boolean;
  reward: number;
  force: string;
}

/** Small armies on both sides; the enemy grows with patrol strength. White keeps home squares so roster keys line up. */
export const SKIRMISH: Record<1 | 2 | 3, SkirmishDef> = {
  1: { fen: '4k1n1/2ppppp1/8/8/8/8/2PPPPP1/1NB1K3 w - - 0 1', aiDepth: 1, enemyCards: false, reward: 12, force: 'A knight and five spears' },
  2: { fen: '1n2kb2/2ppppp1/8/8/8/8/2PPPPP1/1NB1K3 w - - 0 1', aiDepth: 2, enemyCards: false, reward: 18, force: 'A knight, a priest and five spears' },
  3: { fen: 'rn2kb2/1pppppp1/8/8/8/8/2PPPPP1/1NB1K2R w K - 0 1', aiDepth: 2, enemyCards: true, reward: 25, force: 'A tower, a knight, a priest and six spears' },
};

interface PatrolStory {
  leader: string;
  taunt: Line[];
  /** Replaces the taunt once the named stronghold has fallen. */
  after?: { location: string; taunt: Line[] };
  chronicle: string;
  theme: BattleTheme;
}

const PATROL_STORY: Record<string, PatrolStory> = {
  p_border: {
    leader: 'Sergeant Rusk',
    theme: 'plains',
    chronicle: 'A raiding party wheels off the road with stolen grain still tied to their saddles.',
    taunt: [
      RAIDER('Sergeant Rusk')('Look at this, lads. A king, out for a ride, and not a wall in sight. Captain Skarn pays double for crowns with heads still in them.'),
      BRAN('Raiders, Majesty. A handful of spears and one rider. Take the vanguard and scatter them; it will be quick work.'),
    ],
    after: {
      location: 'thornfield',
      taunt: [
        RAIDER('Sergeant Rusk')('Look at this, lads. A king, out for a ride, and not a wall in sight. Skarn has walked north and left us unpaid. Your crown will settle the account.'),
        BRAN('Skarn’s leftovers, Majesty. A handful of spears and one rider. Take the vanguard and scatter them; it will be quick work.'),
      ],
    },
  },
  p_wood: {
    leader: 'Tracker Illa',
    theme: 'forest',
    chronicle: 'Shapes peel away from the tree line. Vessa’s stalkers have been pacing the host for a mile.',
    taunt: [
      RAIDER('Tracker Illa')('The Huntmaster said you would come this way. She said to tell you the wood has already decided how this ends.'),
      KING('Then the wood can tell me itself. Vanguard, with me.'),
    ],
    after: {
      location: 'blackwood',
      taunt: [
        RAIDER('Tracker Illa')('The Huntmaster yielded the fort. She did not yield for us. The wood is still ours, and it has decided how this ends.'),
        KING('Then the wood can tell me itself. Vanguard, with me.'),
      ],
    },
  },
  p_moor: {
    leader: 'Outrider Kesk',
    theme: 'moor',
    chronicle: 'Ironmoor’s outriders come over the heather in a neat line, a priest of the forge at their centre.',
    taunt: [
      RAIDER('Outrider Kesk')('This is the iron road. No one rides it without the Forgemaster’s mark. Turn back or be added to the pit crews.'),
      BRAN('They have a forge-priest with them and they hold formation. These will think before they strike, Majesty.'),
    ],
  },
  p_lake: {
    leader: 'Reaver Holt',
    theme: 'forest',
    chronicle: 'The reavers have beached their boats and burned a fishing shed to make the point. Mist comes in off the lake.',
    taunt: [
      RAIDER('Reaver Holt')('Hollowmere pays us in fish and silence. You are bad for both. Over the side with them!'),
      KING('Maera’s people have paid enough. Break them.'),
    ],
  },
  p_ash: {
    leader: 'Deacon Sarn',
    theme: 'abbey',
    chronicle: 'Grey-robed zealots walk out of the ash in step, singing. They have brought a siege tower to a skirmish.',
    taunt: [
      RAIDER('Deacon Sarn')('The litany must not be interrupted. You are an interruption. Brothers, sisters: correct it.'),
      BRAN('Zealots with a tower and sorcery, and they do not fear dying. Give them no free ground, Majesty.'),
    ],
  },
  p_north: {
    leader: 'Guard-Captain Thane',
    theme: 'throne',
    chronicle: 'The Throne Guard bars the last road in black plate. None of them has blinked since you came into view.',
    taunt: [
      RAIDER('Guard-Captain Thane')('He is waiting for you. He has been waiting a long time. But he said we were to make certain you were worth it.'),
      KING('Tell him I am on my way. In fact, I will tell him myself.'),
    ],
  },
};

export function patrolIntro(patrolId: string, locations?: Record<string, LocationStatus>): Line[] {
  const st = PATROL_STORY[patrolId];
  if (st?.after && locations?.[st.after.location] === 'conquered') return st.after.taunt;
  return st?.taunt ?? [RAIDER('Dominion Raider')('A golden banner, this far from its walls? Take them!')];
}

export function patrolLeader(patrolId: string): string {
  return PATROL_STORY[patrolId]?.leader ?? 'a Dominion sergeant';
}

export function skirmishBattle(patrolId: string): BattleConfig | null {
  const p = PATROLS.find((x) => x.id === patrolId);
  if (!p) return null;
  const def = SKIRMISH[p.strength];
  const st = PATROL_STORY[patrolId];
  const leader = patrolLeader(patrolId);
  return {
    id: `skirmish_${patrolId}`,
    kind: 'skirmish',
    title: p.name,
    subtitle: 'Skirmish on the road',
    enemyCommander: leader,
    fen: def.fen,
    aiDepth: def.aiDepth,
    enemyCards: def.enemyCards,
    playerStartGold: 4,
    enemyStartGold: p.strength === 3 ? 6 : 3,
    theme: st?.theme ?? 'plains',
    intro: st?.chronicle ?? 'Steel is drawn on the open road.',
    roster: { bke8: { short: leader, name: `${leader} of the ${p.name}`, trait: 'Rides the same loop of road every day and resents all of it.' } },
    sourceId: patrolId,
    reward: def.reward,
  };
}

// ------------------------------------------------------------------ fixed scenes

const PROLOGUE: Line[] = [
  WREN('Write this down, I told myself, because no one else will. In the thirtieth year of the long peace, the Obsidian Dominion crossed the river at Thornfield and began charging Aurelians a toll to walk their own road.'),
  BRAN('Majesty. Three villages have paid in grain. One paid in sons. Captain Skarn sits on our bridge counting both.'),
  KING('Then we ride. How many strongholds stand between us and the Black Throne, Marshal?'),
  BRAN('Six, counting the Throne. I took four of them once, under a better commander than me. I would rather not say how that ended.'),
  WREN('He never does say. I have been asking for thirty years.'),
  KING('Sister Wren, you ride with us. If this is to be the last war, I want it remembered properly.'),
  WREN('Every soldier by name, Majesty. That has always been the arrangement.'),
  BRAN('Thornfield first. Follow the road north to the bridge. And when you have crowns to spend, the War Council sits in Sunspire, behind you.'),
];

/** Blackwood taken after the Abbey: the Marshal has already confessed, so nobody pretends otherwise. */
const BLACKWOOD_VICTORY_AFTER_ABBEY: Line[] = [
  VESSA('Well hunted. I yield the wood. You have earned one true thing from me, king, so listen.'),
  VESSA('The Empress at Frostgate is not what your songs say. She does not guard the pass to keep you out. Ask her what she is keeping in.'),
  KING('She remembered Morvane’s banner, Marshal. So do we, now.'),
  BRAN('She was a girl with a short bow when we came through. He let her go. He was like that, before the chair.'),
  WREN('Blackwood Fort has fallen, and the road to Frostgate Keep lies open. The Marshal answered a question about the last war today without being asked twice. I have noted the date.'),
];

export const EPILOGUE: string[] = [
  'The Black Throne lies in pieces on the floor of its own hall. Without it the Dominion did not fall so much as wake: garrisons laid down their spears in the order they had been raised, and went home to villages some of them could barely remember.',
  'Lord Marshal Morvane walked out of the hall on Brannoch’s arm. He lived eleven days more, an old man at last, and spent most of them in the sun. He asked to be buried at Thornfield, beside the bridge, facing south.',
  'Ysolde came down from Frostgate in the spring. She did not take the room in Sunspire. She took the ruined abbey instead, and the Forgemaster’s freed crews rebuilt it stone by stone. Sister Wren has her old cell back, and a great deal of rewriting to do.',
  'As for {king}: there is a crown in Aurelia, and there is a road north that no one charges a toll to walk. The chronicle records that the King still rides it, some mornings, with no army at all.',
  'Every soldier is in the book by name. That was always the arrangement.',
];

const SHRINE_BLESSING: Line[] = [
  HERMIT('Kneel a moment, rider. The Dawn does not take sides, but it has always had a weakness for the outnumbered.'),
  HERMIT('Take this with you. It will be in your hand when you next storm a stronghold. Come back when the war has turned a page; the light is not mine to give twice in one chapter.'),
];

const VILLAGE: Record<string, { first: Line[]; later: Line[]; ended: Line[] }> = {
  millbrook: {
    first: [
      TOBIN('Majesty! Millbrook has not much, but what it has marches with you. The mill has been grinding for the host since dawn.'),
      TOBIN('Take the village purse. No, take it. Better it buys spears in Sunspire than sits here waiting for a toll-taker.'),
    ],
    later: [
      TOBIN('We passed the hat again when word came of your last battle. Folk gave more this time. Winning does that.'),
      TOBIN('Spend it on the lads, Majesty. Half of them are ours.'),
    ],
    ended: [TOBIN('No tolls, no raiders, and the wheat is in. Sit and have some bread, Majesty. There is nothing left to pay for.')],
  },
  hollowmere: {
    first: [
      MAERA('So the crown remembers Hollowmere exists. We have paid the Dominion in fish for three years. I would sooner pay you; you at least say thank you.'),
      MAERA('Here. Lake silver, such as it is. Buy something sharp with it.'),
    ],
    later: [
      MAERA('The nets came up heavy this week, and nobody in black came to take the half of it. That is your doing. This is our thanks.'),
    ],
    ended: [MAERA('The lake is quiet. Properly quiet, not the frightened kind. Hollowmere will not forget who made it so.')],
  },
};

// ------------------------------------------------------------------ resolvers

export interface StoryContext {
  locations: Record<string, LocationStatus>;
  flags: Record<string, boolean>;
  chapter: number;
}

const taken = (ctx: StoryContext, id: string) => ctx.locations[id] === 'conquered';
export const conqueredCount = (locations: Record<string, LocationStatus>) =>
  CHAPTERS.reduce((n, c) => n + (locations[c.locationId] === 'conquered' ? 1 : 0), 0);

function npcLines(id: string, ctx: StoryContext): Line[] | null {
  const n = conqueredCount(ctx.locations);
  const ended = taken(ctx, 'throne');
  switch (id) {
    case 'npc_marshal':
      if (ended)
        return [
          BRAN('I carried him out of that hall, Majesty. Thirty years late. He weighed nothing at all.'),
          BRAN('The patrols that still roam have not heard the news, or do not believe it. Ride them down if you like. The men enjoy the exercise.'),
        ];
      if (taken(ctx, 'abbey') && taken(ctx, 'frostgate'))
        return [
          BRAN('Only the Throne remains, due north where both roads meet. He will fight with a full host, the whole treasury, and he will see three moves deep.'),
          BRAN('Spend every crown you have at the War Council before we go. There is no sense dying rich.'),
          BRAN('And, Majesty. If I ask you to stop when it is over, stop. Whatever the chair says.'),
        ];
      if (taken(ctx, 'abbey'))
        return [
          BRAN('Now you know. I left my commander in a chair and told the world he was dead. I have marched north every night since, in my sleep.'),
          taken(ctx, 'blackwood')
            ? BRAN('Frostgate still bars the western road to the Throne. Blackwood is behind us, so the pass lies open. Bring a cloak.')
            : BRAN('Frostgate still bars the western road to the Throne, and Blackwood Fort bars the road to Frostgate. The wood must fall first.'),
        ];
      if (n >= 1) {
        const west = taken(ctx, 'blackwood');
        const east = taken(ctx, 'ironmoor');
        const first = west && east
          ? BRAN('Blackwood and Ironmoor are ours. Frostgate Keep waits in the north-west and the Ashen Abbey in the north-east, each with a full host behind its walls.')
          : west
            ? BRAN('The western wood is ours. Ironmoor still stands in the east: Dorn is short a tower and his horse, but his soldiers think a move ahead.')
            : east
              ? BRAN('The mines are ours. Blackwood still stands in the west: Vessa has no queen, but she knows every root of that forest.')
              : BRAN('Blackwood to the west, Ironmoor to the east. Vessa has no queen; Dorn is short a tower and his horse. Neither will be as soft as Skarn.');
        return [
          first,
          BRAN('Past Blackwood lies Frostgate. Past Ironmoor, the Ashen Abbey. Both roads end at the Black Throne, and we need both.'),
          BRAN('Dominion patrols ride the roads now. Beat one and they pay in crowns and stay beaten. Avoid them if the host is tired.'),
        ];
      }
      return [
        BRAN('Thornfield Crossing lies up the north road, at the river. Ride into the camp and I will bring up the host.'),
        BRAN('A word on fighting, Majesty. Hold the centre of the field and the gold comes to you. Gold buys cards, and cards win wars that steel alone would lose.'),
        BRAN('Every soldier who falls in a battle we win is gone for good. Fresh recruits will fill the line, but they will not be the same faces. Spend lives like crowns: carefully.'),
      ];
    case 'npc_chronicler':
      if (ended)
        return [
          WREN('I am rewriting thirty years of chronicle, Majesty. It turns out most of it happened differently.'),
          WREN('The memorial wall in Sunspire is complete. I checked every name twice. Go and read it, when you can bear to.'),
        ];
      if (taken(ctx, 'abbey'))
        return [
          WREN('My abbey still smells of smoke. But the choir stalls are empty, and I find I prefer the silence to that litany.'),
          WREN('I keep thinking of the iron bands from Ironmoor. You do not chain a lord to his throne unless part of him is trying to leave it.'),
        ];
      if (n >= 1)
        return [
          WREN('I have opened a new volume. The War Council in Sunspire keeps the journal and the memorial; I add to both after every battle.'),
          WREN('They say the Shrine of the Dawn, on the eastern road north of the river, blesses a commander once in each chapter of a war. I am told it is worth the ride.'),
          WREN('And the Marshal is hiding something. A chronicler knows the sound of a man leaving out a paragraph.'),
        ];
      return [
        WREN('I keep the names, Majesty. Every soldier in your host has one, and a story, and someone at home. You will see them on the field.'),
        WREN('When one of them falls in a battle you win, I carve the name on the memorial wall in Sunspire. I would be glad to carve very few.'),
        WREN('Ride well. I will be a little behind you, with the ink.'),
      ];
    case 'npc_miller':
      if (ended) return [TOBIN('My youngest came home from your host with a scar and a medal and will not stop talking. Thank you for the first two. The third I will bear.')];
      if (n >= 2)
        return [
          TOBIN('Carters say there is a strongbox out east on the open moor, past the mines, where a Dominion paymaster’s wagon went into the bog. Nobody has dared fetch it.'),
          TOBIN('And mind the Ironmoor outriders. They are a harder sort than the bridge rabble.'),
        ];
      return [
        TOBIN('Old Tobin, Majesty, miller here since before your father’s beard. The Border Raiders ride a loop east of the bridge, between the river and the shrine. Greedy, but few. Good practice.'),
        TOBIN('If you want honest treasure: my grandfather buried the mill’s savings west of the capital, down by the river meadows, the year of the last war. He never dug it up.'),
        TOBIN('And there is a smuggler’s cache north-east of here, this side of the river, where the bank bends. I have never looked. I am a law-abiding man.'),
      ];
    case 'npc_fisher':
      if (ended) return [MAERA('I sailed to the north shore yesterday, just because I could. Nobody stopped me. Strangest thing I ever felt.')];
      if (n >= 3)
        return [
          MAERA('Lake Reavers work the north shore now. They burn what they cannot carry. If you meet them, do not be gentle.'),
          MAERA('North of the lake, on the high ground before the Throne road, there is an old war grave. My father said the last army buried a chest with its dead. Something holy in it.'),
        ];
      return [
        MAERA('You want Blackwood? Follow the road west and south from here. You want Frostgate? North and west, and bring a cloak.'),
        MAERA('Far to the west, where the river comes out of the deep forest, the stalkers keep a cache. Coin, and something for laying ambushes. They guard it badly.'),
        MAERA('I fish. I see things. Nobody ever asks the fisherwoman. You asked. That is one mark in your favour.'),
      ];
    case 'npc_hermit':
      if (ended) return [HERMIT('You did not sit. I have kept this shrine for fifty years waiting for someone not to sit. I think I may finally take a holiday.')];
      if (n >= 3)
        return [
          HERMIT('There was a throne in the north before there was a Dominion. It does not care who warms it. It cares only that someone does.'),
          HERMIT('I told a marshal that once, thirty years ago, at this very stone. He laughed. He said he was only going to end a war.'),
          HERMIT('Step up to the shrine itself if you seek the blessing. It renews with each stronghold you take.'),
        ];
      return [
        HERMIT('The shrine gives a blessing once in every chapter of a war: a card for your opening hand. Ride up to the stone and ask.'),
        HERMIT('Light keeps no ledgers, but I do notice things. A wagon of Dominion pay went missing on the eastern moor. It is still there, and the bog has not eaten all of it.'),
        HERMIT('Go gently, king. Wars are easy to begin, and the endings are where the trouble is.'),
      ];
    case 'npc_deserter':
      if (ended) return [VARR('I burned the black banner, Majesty. Then I washed the ash and found one gold thread left. I am keeping it.')];
      if (taken(ctx, 'abbey') || taken(ctx, 'frostgate'))
        return [
          VARR(
            taken(ctx, 'abbey')
              ? 'So you know who he is. Then know this: he drills the Throne Guard on the last road himself. They fight like he does. Like you do, I think.'
              : 'You have come a long way north since we last spoke. Then know this: the Dread Lord drills the Throne Guard on the last road himself. They fight the way Aurelia fights. Ask yourself why.',
          ),
          VARR('The guard hides its pay east of the Throne, past the hall, near the sea cliffs. And the Empress’s people keep a cache in the far north-west, under the mountains, with a summoning in it.'),
          VARR('When you face him, he will tell you to win. He means it. That is the worst part.'),
        ];
      return [
        VARR('Do not draw. I am finished with them. Varr. I carried the Dread Lord’s standard for nine years.'),
        VARR('Do you know what I saw, the day the rain got into the paint? Gold. The black banner is gold underneath. A sun on white. I ran that night.'),
        VARR('I can pay for my life with a secret. The zealots of the Abbey keep their tithes far out in the north-east, beyond the ash, with a firestorm scroll on top. Take it before they use it on you.'),
      ];
    default:
      return null;
  }
}

/** Resolve a dialogue scene id to its lines for the current state of the war. */
export function getScene(id: string, ctx: StoryContext): DialogueScene | null {
  let lines: Line[] | null = null;
  if (id === 'prologue') lines = PROLOGUE;
  else if (id === 'shrine_blessing') lines = SHRINE_BLESSING;
  else if (id.startsWith('intro_')) lines = CHAPTER_BY_LOCATION[id.slice(6)]?.intro ?? null;
  else if (id === 'victory_blackwood' && taken(ctx, 'abbey')) lines = BLACKWOOD_VICTORY_AFTER_ABBEY;
  else if (id.startsWith('victory_')) lines = CHAPTER_BY_LOCATION[id.slice(8)]?.victory ?? null;
  else if (id.startsWith('defeat_')) {
    const ch = CHAPTER_BY_LOCATION[id.slice(7)];
    lines = ch ? [WREN(ch.defeat)] : null;
  } else if (id.startsWith('patrol_')) lines = patrolIntro(id.slice(7), ctx.locations);
  else if (id.startsWith('village_')) {
    const v = VILLAGE[id.slice(8)];
    if (v) lines = taken(ctx, 'throne') ? v.ended : ctx.flags[`met_${id.slice(8)}`] ? v.later : v.first;
  } else lines = npcLines(id, ctx);
  return lines ? { id, lines } : null;
}

/** The current objective line for the HUD. */
export function objectiveFor(locations: Record<string, LocationStatus>): string {
  const t = (id: string) => locations[id] === 'conquered';
  if (t('throne')) return 'The war is won. The realm is yours to ride.';
  if (!t('thornfield')) return 'Ride north to Thornfield Crossing and break Captain Skarn’s toll.';
  if (t('abbey') && t('frostgate')) return 'Both roads are open. Ride north to the Black Throne and face the Dread Lord.';
  const todo: string[] = [];
  if (!t('blackwood')) todo.push('take Blackwood Fort in the western forest');
  else if (!t('frostgate')) todo.push('storm Frostgate Keep in the north-west');
  if (!t('ironmoor')) todo.push('seize the Ironmoor Mines to the east');
  else if (!t('abbey')) todo.push('silence the Ashen Abbey in the north-east');
  const s = todo.join(', and ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

// ------------------------------------------------------------------ upgrades

export const UPGRADES: UpgradeDef[] = [
  { id: 'warchest', name: 'Royal War Chest', desc: 'Begin every battle with +3 gold per level.', costs: [30, 60, 100] },
  { id: 'quartermaster', name: 'Quartermaster', desc: 'Level 1: open every battle with an extra Command card. Level 2: and a Magic card as well.', costs: [40, 90] },
  { id: 'veterans', name: 'Veterans’ Hall', desc: 'Seasoned troops inspire the line: +1 starting gold per level for every 4 soldiers who have survived two battles.', costs: [35, 80] },
  { id: 'scouts', name: 'Royal Scouts', desc: 'Level 1: your map shows treasure and Dominion patrols. Level 2: scouts raid enemy supply, and the Dominion begins each battle with 3 less gold.', costs: [25, 70] },
  { id: 'chapel', name: 'Field Chapel', desc: 'Healers follow the host. After each victory, one fallen soldier per level is saved and returns to the ranks.', costs: [45, 100] },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u])) as Record<UpgradeId, UpgradeDef>;

export const COMMAND_CARDS: CardId[] = ['fortify', 'ambush', 'rally', 'ransom'];
export const MAGIC_CARDS: CardId[] = ['firestorm', 'freeze', 'summon', 'teleport', 'divine'];
/** What the shrine may grant. */
export const SHRINE_CARDS: CardId[] = ['fortify', 'ambush', 'rally', 'ransom', 'freeze', 'summon', 'teleport', 'divine', 'firestorm'];

// ------------------------------------------------------------------ recruits

/** Replacements for the fallen, used once the standing pools of names run dry. */
export const RECRUITS: Record<string, string[]> = {
  p: [
    'Hale|Hale, a ferryman’s boy', 'Nessa|Nessa, a weaver from Millbrook', 'Corin|Corin, the cooper’s third son', 'Tam|Tam, who lied about his age',
    'Brida|Brida, a goose-girl with a pike', 'Osk|Osk, a freed miner of Ironmoor', 'Wilf|Wilf, a bell-ringer', 'Hanna|Hanna, a fisher of Hollowmere',
    'Garrick|Garrick, a tollhouse orphan', 'Petra|Petra, a mason’s daughter', 'Alder|Alder, a charcoal burner', 'Sib|Sib, the baker’s youngest',
    'Marn|Marn, a shepherd without sheep', 'Odo|Odo, a retired poacher', 'Fennick|Fennick, a ploughboy', 'Isa|Isa, a tinker’s apprentice',
  ],
  n: ['Sir Aldous|Sir Aldous of the Reed Marches', 'Dame Rhosyn|Dame Rhosyn the Swift', 'Sir Bevan|Sir Bevan Half-Shield', 'Dame Corisande|Dame Corisande of Thornfield', 'Sir Hugh|Sir Hugh the Younger', 'Dame Ysmay|Dame Ysmay Greywater'],
  b: ['Brother Aldhelm|Brother Aldhelm of Millbrook', 'Sister Oriel|Sister Oriel of the Dawn', 'Canon Piers|Canon Piers the Patient', 'Mother Sunniva|Mother Sunniva of the Low Chapel', 'Brother Fen|Brother Fen, lately a novice'],
  r: ['Warden Garth|Warden Garth of the River Gate', 'Castellan Ines|Castellan Ines of Thornfield Bridge', 'Warden Hollis|Warden Hollis of the Mill Tower', 'Castellan Brue|Castellan Brue the Mason'],
  q: ['Princess Maelys|Princess Maelys, the King’s sister', 'Lady Regent Isaura|Lady Regent Isaura of Sunspire', 'Lady Commander Thea|Lady Commander Thea of the Dawn Guard', 'Duchess Rowena|Duchess Rowena of the Southmarch'],
  k: [],
};

export const RECRUIT_TRAITS = [
  'Took the place of a friend on the memorial wall.',
  'Volunteered the morning after the last battle.',
  'Carries a predecessor’s shield, dents and all.',
  'Has read the chronicle and wants to be in it.',
  'Joined when the host marched through their village.',
  'Promised someone on the wall they would finish the job.',
  'New to the line, and determined not to show it.',
  'Was told the pay was good. Stayed for other reasons.',
];
