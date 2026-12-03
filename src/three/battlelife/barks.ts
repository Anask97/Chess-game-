/**
 * What the armies say. Lines are grouped by moment, side and piece type.
 * Tokens: {victim} {killer} {commander} {lord} {title} {king} {name}
 * {commander} leads the enemy host; {lord} is the Dominion's king piece on this field.
 */
import type { CardId, PieceSymbol, Side } from '../../game/types';

type Pool = readonly string[];
type ByType = Record<PieceSymbol, Pool>;

export const SELECT: Record<Side, ByType> = {
  w: {
    p: ['Your orders, sire?', 'Ready, my lord.', 'Point me at them.', 'Spear is sharp, sire.', 'I will hold or I will fall.', 'For hearth and harvest!', 'Say the word.'],
    n: ['Dawnmane is restless!', 'Give me open ground!', 'A knight rides where he is needed.', 'Lance couched, sire.', 'Over their heads and into their flank!', 'My oath is yours.'],
    b: ['The Light guides my path.', 'A blessing on this road.', 'I walk the slant way, as scripture bids.', 'Speak, and I shall preach it in steel.', 'Mercy first. Then the mace.'],
    r: ['The wall stands ready.', 'Stone does not hurry, sire. It arrives.', 'Open a road and I will hold it.', 'Highwall answers.', 'Name the gate. I will keep it.'],
    q: ['Where shall I strike, my King?', 'The dawn is mine to carry.', 'Choose well. I do not miss.', 'Let them see the crown come for them.', 'At last, something worth my blade.'],
    k: ['I am with you.', 'A king walks slowly, and never back.', 'Guard me well, and I will guard the realm.', 'Aurelia stands while I stand.'],
  },
  b: {
    p: ['...', 'We obey.', 'Flesh for the throne.', 'Point. We kill.'],
    n: ['The hunt begins.', 'I smell gold.', 'Loose me.'],
    b: ['The ash speaks.', 'The rite is ready.', 'Kneel and be counted.'],
    r: ['The Black Keep moves.', 'Iron waits.', 'Nothing passes.'],
    q: ['Whisper it, and it dies.', 'How tedious. Proceed.', 'I am the knife in the dark.'],
    k: ['I do not blink.', 'The throne is patient.', 'Bring me their crown.'],
  },
};

export const MOVE: Record<Side, ByType> = {
  w: {
    p: ['Forward! Shields together!', 'Advancing!', 'Step by step, lads.', 'Hold the line with me!', 'One more pace for Aurelia!', 'Keep close!'],
    n: ['Hyah! Ride!', 'Over the top!', 'Follow my banner!', 'Wind at my back!', 'They never watch the flank.'],
    b: ['The path is lit.', 'Go with grace.', 'By the slant road, swiftly.', 'Light, make straight my way.'],
    r: ['Make way for the wall!', 'Rolling forward.', 'The gate moves with me.', 'Stone on the march!'],
    q: ['Out of my way.', 'I take the field.', 'Watch, and learn.', 'The sun rises where I stand.'],
    k: ['A measured step.', 'Steady. Your King is here.', 'I move, and the realm moves with me.'],
  },
  b: {
    p: ['Crawl forward.', 'Closer. Closer.', 'The pit behind, the gold ahead.', 'March, maggots!'],
    n: ['From the shadows!', 'Hooves on bone!', 'You did not see me.', 'Run them down.'],
    b: ['The ash drifts where it will.', 'I bring the rite to them.', 'A crooked road to a straight grave.'],
    r: ['The keep advances.', 'Grind them.', 'Iron rolls.'],
    q: ['I am already there.', 'Hush now.', 'Let me look at them more closely.'],
    k: ['The throne shifts.', 'I am not hiding. I am waiting.'],
  },
};

/** Shouted by the attacker as the blow is struck. */
export const ATTACK: Record<Side, Pool> = {
  w: ['For Aurelia!', 'For the crown!', 'Have at you!', 'Dawn take you!', 'Steel and sunlight!', 'This is for Harrowmere!', 'Yield or fall!', 'Charge!'],
  b: ['Die!', 'Your gold is ours!', 'Break!', 'Into the ash with you!', 'Kneel!', 'Feed the throne!', 'Scream for me!'],
};

/** Killer, after the kill. */
export const BOAST: Record<Side, Pool> = {
  w: [
    '{victim} will trouble us no more.',
    'One less shadow on the field.',
    'That is how Aurelia answers!',
    '{victim} is down! Press them!',
    'Tell {commander} who sent you, {victim}.',
    'The Light be thanked. Next!',
    'Did you see that, lads?',
    'Clean through. Who is next?',
  ],
  b: [
    '{victim} squealed. They all squeal.',
    'Another golden corpse.',
    'I will wear {victim}’s crest as a trophy.',
    'Soft. Aurelia is soft.',
    'Your {victim} is meat for crows.',
    'One by one, little kingdom.',
    'The throne is fed.',
  ],
};

/** Comrades of the killer. */
export const CHEER: Record<Side, Pool> = {
  w: ['Well struck, {killer}!', 'Huzzah for {killer}!', 'They bleed like any man!', 'Aurelia! Aurelia!', 'That is one for the songs!', '{killer} has the measure of them!', 'Push on! They are breaking!'],
  b: ['More! More!', '{killer} feeds well.', 'Hah! Did you hear it crunch?', 'Blood for the Black Throne!', 'Leave some for us, {killer}.', 'Their gold is ours!'],
};

/** Comrades of the victim. */
export const MOURN: Record<Side, Pool> = {
  w: [
    'They’ve slain {victim}!',
    '{victim} is down! Close the gap!',
    'No! {victim}!',
    'Avenge {victim}!',
    '{victim} has fallen. Hold, hold!',
    'Gods keep you, {victim}.',
    'We will sing for {victim} tonight. Fight now!',
    'Do not look back. {victim} would not.',
  ],
  b: ['{victim} was weak.', 'Step over the corpse.', '{victim} has failed the throne.', 'Curse them! {victim} is ended.', 'They will pay double for {victim}.', 'Fill the gap, worms!'],
};

/** When the King or Queen themselves fall or a heavy piece dies, the mood is graver. */
export const MOURN_GREAT: Record<Side, Pool> = {
  w: ['The Queen! They have struck down the Queen!', '{victim} is lost! Rally to the King!', 'Without {victim} we fight twice as hard!'],
  b: ['{victim}... gone? Impossible.', 'The Empress will have your skins for losing {victim}!', 'Hold your ranks or I flay you myself!'],
};

export const FIRE_DEATH: Record<Side, Pool> = {
  w: ['Fire from the sky! {victim} is gone!', 'Sorcery! They burned {victim} alive!'],
  b: ['It burns! {victim} burns!', 'Their witchfire took {victim}!'],
};

/** side = the side whose king is under attack. */
export const KING_IN_CHECK: Record<Side, Pool> = {
  w: ['I stand. Hold fast!', 'To me, Aurelia!', 'A scratch. Guard the approach!', 'Your King is not so easily taken.'],
  b: ['Guards! To me!', 'Insolence. Remove them.', 'You dare?', 'Fools! Shield your lord!'],
};
export const CHECK_DEFEND: Record<Side, Pool> = {
  w: ['Protect the King!', 'Shields to the King!', 'The King is threatened! Close ranks!', 'Between them and the crown, now!', 'Not our King. Not today.'],
  b: ['Shield {lord}!', 'To the standard, dogs!', 'Close up around {lord} or we all burn!'],
};
export const CHECK_ATTACK: Record<Side, Pool> = {
  w: ['{lord} is exposed!', 'Their crown trembles!', 'We have them cornered!', 'Check! Press them hard!', '{lord} is on the run!'],
  b: ['Your King is ours.', 'Run, little King.', 'The crown rolls soon.', 'We can smell his fear.', 'Check. Kneel.'],
};

export const TAUNT: Pool = [
  'Your gold will line our coffers.',
  'We burned Harrowmere. We will burn you.',
  'Take your time. The dead are patient.',
  'I can hear your heart from here.',
  'Every move you make, we have already buried.',
  'Aurelia. Such a pretty name for a graveyard.',
  'Your little King looks tired.',
  'The crows are already circling, golden one.',
  'When your walls fall, I will keep your banners as rags.',
  'Kneel now and we kill you quickly.',
  'The Black Throne remembers every insult.',
  '{commander} thinks. Pray while you can.',
  'Hush. {commander} is choosing who dies.',
  'We do not tire. We do not forgive.',
];

export const YOUR_TURN: Pool = ['Your orders, sire?', 'The field is yours, my lord.', 'We await your word.', 'What now, sire?', 'They have moved. Our answer?'];

export const IDLE: Record<Side, Pool> = {
  w: [
    'Keep your shield up, lad.',
    'My feet are killing me.',
    'Think the King sees us back here?',
    'When this is done, I am going home to the orchards.',
    'Steady. Steady now.',
    'They are uglier up close.',
    'Did anyone feed the horses?',
    'I had a dream we won.',
    'Stop fidgeting with that spear.',
    'My mother said join the bakers. Did I listen?',
    'Smell that? Rain before nightfall.',
    'Hold the line. That is all we have to do.',
    'I heard the Queen fights like ten men.',
    'If I fall, tell Maren I kept the ring.',
    'Quiet in the ranks!',
    'First round in Aurelia is on me, if we live.',
  ],
  b: [
    'Hungry.',
    'I want the tall one’s boots.',
    'Stop breathing so loudly.',
    'The pit was warmer than this.',
    'When do we burn something?',
    'I have counted them. There are not enough.',
    'Gold. I can taste it.',
    'Stand still or the lash finds you.',
    'They pray. It will not help.',
    'Sharpen it again.',
  ],
};

export const LOW: Record<Side, Pool> = {
  w: ['We are few, but we are Aurelia!', 'Back to back, brothers. To the last.', 'So few of us left. Make each blow count.'],
  b: ['Hold, you curs! The throne does not retreat!', 'They thin us. No matter. Kill the King.', 'Where are the reserves?!'],
};

export const START_W: Pool = [
  'Men of Aurelia! {title} Hold the line, and the dawn is ours!',
  'Soldiers of the golden realm! They came for our homes. Send them back in pieces!',
  'Aurelia! Shields high, hearts higher. Today we take back what is ours!',
  'Look at them. They fight for fear. We fight for home. Forward!',
];
export const START_B: Pool = [
  '{commander} sends regards. Kneel, or burn.',
  'I am {commander}. Remember the name while you still have tongues.',
  'So this is Aurelia’s host. {commander} expected more.',
  'Break them. {commander} wants the golden King alive.',
];
export const START_RANKS: Pool = ['Aurelia! Aurelia!', 'For the King!', 'Stand fast!', 'Hoo-rah!'];

export const WIN_W: Pool = ['Victory! The day is ours!', 'The Dominion is broken! Aurelia stands!', 'Sound the horns! We have won the field!', 'Raise the banners! Let them hear it in the capital!'];
export const WIN_W_RANKS: Pool = ['We did it! We live!', 'Long live the King!', 'Aurelia! Aurelia! Aurelia!', 'Home. We are going home.'];
export const LOSE_B: Pool = ['This is not... the end...', 'The throne will remember.', 'Retreat! Fall back to the keep!'];
export const WIN_B: Pool = ['Your crown is mine.', 'Chain the survivors. Burn the rest.', 'Aurelia falls. As all things fall.', 'Kneel. It is over.'];
export const LOSE_W: Pool = ['The King... the King is taken.', 'Fall back! Save who you can!', 'We will return. Aurelia does not die here.'];
/** One field among many: a won or lost skirmish or stronghold does not end the war. */
export const WIN_W_LOCAL: Pool = ['Victory! The field is ours!', 'They break! Hold your ranks and let them run!', 'Sound the horns! {commander} is beaten!', 'Raise the banner here. On to the next!'];
export const LOSE_B_LOCAL: Pool = ['Enough. Fall back!', 'The field is yours. The war is not.', 'Withdraw! Leave the wounded!'];
export const WIN_B_LOCAL: Pool = ['Run home, little King.', 'Let them go. They will be back, and fewer.', 'The field is ours. Strip the dead.', 'Tell your Marshal how it went.'];
export const LOSE_W_LOCAL: Pool = ['Fall back in good order! We come again!', 'Sound the retreat. Carry the wounded!', 'Not today. But we will be back.'];
export const DRAW: Pool = ['Neither side gives. The field falls silent.', 'Enough blood for one day.'];

interface CardLines {
  cast: Pool;
  react: Pool;
}
/** `cast` is spoken by the side that played the card, `react` by the other side. */
export const CARD_LINES: Record<Side, Record<CardId, CardLines>> = {
  w: {
    ransom: { cast: ['Gold well spent. Welcome back, friend.', 'Paid in full. Return to the line!'], react: ['They buy back their dead? Kill it again.'] },
    ambush: { cast: ['Now! Out of the tall grass!', 'Sellswords, earn your coin!'], react: ['Where did that one come from?!'] },
    fortify: { cast: ['Raise the shields! Hold the line!', 'Lock shields! None shall pass!'], react: ['Hiding behind tin. It will not last.'] },
    rally: { cast: ['For the banner! For the crown! Charge!', 'With me, lads! Run them down!'], react: ['The little spear runs at us. Amusing.'] },
    firestorm: { cast: ['Heavens, loose your fire!', 'Let the sky judge them!'], react: ['It burns! The sky is burning!', 'Witchfire! Scatter!'] },
    freeze: { cast: ['Winter, answer the worthy!', 'Let the frost bind their feet!'], react: ['My legs... I cannot... move...', 'C-cold... so cold...'] },
    summon: { cast: ['From the old barrows, an oath is answered!', 'Rise, knight of the fallen age!'], react: ['A ghost rides for them? Cut it down!'] },
    teleport: { cast: ['Between one breath and the next!', 'Hold on to your helm!'], react: ['Sorcery! It was not there a moment ago!'] },
    divine: { cast: ['The old gods keep our walls!', 'Light, shield your faithful!'], react: ['Their gods are loud today.'] },
  },
  b: {
    ransom: { cast: ['Crawl back from the pit. You are not done.', 'Death is no excuse. Rise.'], react: ['We killed that one already!'] },
    ambush: { cast: ['Cutthroats. Now.', 'From the dark, my pretties.'], react: ['Ambush! Watch the flanks!', 'They were hiding among the dead!'] },
    fortify: { cast: ['Iron skin. Let them break their teeth.'], react: ['Our blades just glance off it!'] },
    rally: { cast: ['Whip them forward!', 'Run, worm, or I eat you!'], react: ['Here they come! Brace!'] },
    firestorm: { cast: ['Burn. All of you, burn.', 'Ash to ash.'], react: ['Fire from the heavens! Get down!', 'Gods, the sky is falling!'] },
    freeze: { cast: ['Be still. Forever, if I wish it.', 'Feel the grave’s breath.'], react: ['I cannot move! Sire, we are frozen!', 'The frost... it has us...'] },
    summon: { cast: ['Rise, hollow rider.', 'The barrows owe me a knight.'], react: ['A wraith on horseback! Steady, steady!'] },
    teleport: { cast: ['Distance is for the living.'], react: ['It vanished! Where did it go? There!'] },
    divine: { cast: ['The Black Rite shields us.'], react: ['Dark prayers. Our steel will not bite!'] },
  },
};

export function pick<T>(pool: readonly T[], avoid?: T): T {
  if (pool.length === 1) return pool[0];
  let x = pool[Math.floor(Math.random() * pool.length)];
  if (x === avoid) x = pool[(pool.indexOf(x) + 1) % pool.length];
  return x;
}

export function fill(line: string, vars: Record<string, string | undefined>): string {
  return line
    .replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    // a name such as "the Dread Lord" may open a sentence
    .replace(/(^|[.!?] )([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}
