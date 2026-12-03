/** The War Council of Sunspire: upgrades, the standing army, the memorial wall and the journal. */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCampaign } from '../store';
import { ACT_TITLES, CHAPTERS, UPGRADES, conqueredCount } from '../story';
import { CARDS } from '../../game/cards';
import { LOCATIONS, PATROLS, CHESTS } from '../worldData';

const GLYPH: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const TYPE_LABEL: Record<string, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const ORDER = ['wke1', 'wqd1', 'wra1', 'wrh1', 'wbc1', 'wbf1', 'wnb1', 'wng1', 'wpa2', 'wpb2', 'wpc2', 'wpd2', 'wpe2', 'wpf2', 'wpg2', 'wph2'];

type Tab = 'council' | 'army' | 'memorial' | 'journal';
const TABS: { id: Tab; label: string }[] = [
  { id: 'council', label: 'Council' },
  { id: 'army', label: 'Army' },
  { id: 'memorial', label: 'Memorial' },
  { id: 'journal', label: 'Journal' },
];

function Upgrades({ atCapital }: { atCapital: boolean }) {
  const crowns = useCampaign((s) => s.crowns);
  const upgrades = useCampaign((s) => s.upgrades);
  const stash = useCampaign((s) => s.cardStash);
  const buy = useCampaign((s) => s.buyUpgrade);
  return (
    <div className="cmp-tabbody">
      <p className="cmp-prose cmp-tight">
        {atCapital
          ? 'The council table is laid with maps and ledgers. Every crown spent here marches with you into every battle that follows.'
          : 'The council sits in Sunspire. Ride to the capital to spend your crowns; what you have already raised is listed here.'}
      </p>
      <div className="cmp-upgrades">
        {UPGRADES.map((u) => {
          const level = upgrades[u.id] ?? 0;
          const max = level >= u.costs.length;
          const cost = max ? 0 : u.costs[level];
          const can = atCapital && !max && crowns >= cost;
          return (
            <div key={u.id} className={`cmp-upgrade ${max ? 'max' : ''}`}>
              <div className="cmp-upgrade-head">
                <b>{u.name}</b>
                <span className="cmp-levels">
                  {u.costs.map((_, i) => (
                    <i key={i} className={i < level ? 'on' : ''} />
                  ))}
                </span>
              </div>
              <div className="cmp-upgrade-desc">{u.desc}</div>
              <button className={`btn ${can ? 'btn-gold' : 'btn-ghost'} cmp-buy`} disabled={max || !atCapital} onClick={() => buy(u.id)}>
                {max ? 'Complete' : !atCapital ? `${cost} crowns · at Sunspire` : `Raise · ${cost} crowns`}
              </button>
            </div>
          );
        })}
      </div>
      <div className="cmp-stash">
        <b>Cards carried</b>{' '}
        {stash.length ? (
          stash.map((c, i) => (
            <span key={i} className={`cmp-cardtag ${CARDS[c].kind}`}>
              {CARDS[c].name}
            </span>
          ))
        ) : (
          <span className="muted">None. The shrine and hidden caches hold cards for your next opening hand.</span>
        )}
      </div>
    </div>
  );
}

function Army() {
  const veterans = useCampaign((s) => s.veterans);
  return (
    <div className="cmp-tabbody">
      <p className="cmp-prose cmp-tight">The standing host of Aurelia. Those who fall in a battle you win are gone for good, and a new recruit takes their place in the line.</p>
      <ul className="cmp-army">
        {ORDER.filter((id) => veterans[id]).map((id) => {
          const v = veterans[id];
          const t = id.charAt(1);
          return (
            <li key={id}>
              <span className="cmp-glyph">{GLYPH[t]}</span>
              <span className="cmp-army-main">
                <b>{v.name}</b>
                <em>{v.trait}</em>
              </span>
              <span className={`cmp-battles ${v.battles >= 2 ? 'vet' : ''}`}>
                {v.battles === 0 ? 'New to the line' : `${v.battles} ${v.battles === 1 ? 'battle' : 'battles'}`}
                <small>{TYPE_LABEL[t]}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Memorial() {
  const memorial = useCampaign((s) => s.memorial);
  return (
    <div className="cmp-tabbody">
      <p className="cmp-prose cmp-tight">
        {memorial.length === 0
          ? 'The wall in the Hall of Dawn is smooth, pale stone. Sister Wren keeps her chisel sharp and hopes to leave it that way.'
          : `${memorial.length} ${memorial.length === 1 ? 'name is' : 'names are'} cut into the wall of the Hall of Dawn. Sister Wren carved each one herself.`}
      </p>
      <ul className="cmp-wall">
        {memorial.map((m, i) => (
          <li key={i}>
            <span className="cmp-glyph">{GLYPH[m.type]}</span>
            <span>
              <b>{m.name}</b>
              <em>
                {m.cause} · {m.battle}
              </em>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Journal() {
  const locations = useCampaign((s) => s.locations);
  const veterans = useCampaign((s) => s.veterans);
  const won = useCampaign((s) => s.battlesWon);
  const lost = useCampaign((s) => s.battlesLost);
  const stats = useCampaign((s) => s.stats);
  const renown = useCampaign((s) => s.renown);
  const memorial = useCampaign((s) => s.memorial);
  const patrols = useCampaign((s) => s.defeatedPatrols);
  const chests = useCampaign((s) => s.openedChests);
  const objective = useCampaign((s) => s.objective);
  const king = veterans.wke1?.short ?? 'the King';
  const n = conqueredCount(locations);
  const done = CHAPTERS.filter((c) => locations[c.locationId] === 'conquered');
  return (
    <div className="cmp-tabbody">
      <div className="cmp-journal-stats">
        <div>
          <b>{n} / 6</b>
          <span>strongholds</span>
        </div>
        <div>
          <b>{won}</b>
          <span>battles won</span>
        </div>
        <div>
          <b>{lost}</b>
          <span>battles lost</span>
        </div>
        <div>
          <b>{stats.crownsEarned}</b>
          <span>crowns earned</span>
        </div>
        <div>
          <b>{renown}</b>
          <span>renown</span>
        </div>
        <div>
          <b>{memorial.length}</b>
          <span>fallen</span>
        </div>
        <div>
          <b>
            {patrols.length} / {PATROLS.length}
          </b>
          <span>patrols routed</span>
        </div>
        <div>
          <b>
            {chests.length} / {CHESTS.length}
          </b>
          <span>caches found</span>
        </div>
      </div>
      <div className="cmp-entry cmp-entry-now">
        <h4>{n >= 6 ? 'Epilogue' : `Chapter ${n + 1}`} · {ACT_TITLES[Math.min(n, ACT_TITLES.length - 1)]}</h4>
        <p>{objective}</p>
        {locations.throne === 'conquered' && (
          <button className="btn btn-gold cmp-epilogue-btn" onClick={() => useCampaign.setState({ screen: 'ending', panel: 'none', prompt: null, dialogue: null, lastReport: null, reportDetail: null })}>
            Read the epilogue
          </button>
        )}
      </div>
      {done.length === 0 && (
        <div className="cmp-entry">
          <h4>Prologue · The Toll</h4>
          <p>
            In the thirtieth year of the long peace the Obsidian Dominion crossed the river and set a toll on Aurelia’s own road. {king} called up the host. Marshal
            Brannoch rides at the King’s right hand and Sister Wren, the chronicler, a little behind with the ink.
          </p>
        </div>
      )}
      {done
        .slice()
        .reverse()
        .map((c) => (
          <div key={c.locationId} className="cmp-entry">
            <h4>
              {c.title} <span>· {LOCATIONS.find((l) => l.id === c.locationId)?.name}</span>
            </h4>
            <p>{c.summary.replaceAll('{king}', king)}</p>
          </div>
        ))}
    </div>
  );
}

export function WarCouncil() {
  const panel = useCampaign((s) => s.panel);
  const dialogue = useCampaign((s) => s.dialogue);
  const crowns = useCampaign((s) => s.crowns);
  const setPanel = useCampaign((s) => s.setPanel);
  const [tab, setTab] = useState<Tab>('council');
  const open = panel !== 'none' && !dialogue;

  useEffect(() => {
    if (panel === 'shop') setTab('council');
    else if (panel === 'memorial') setTab('army');
    else if (panel === 'journal' || panel === 'map') setTab('journal');
  }, [panel]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPanel('none');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setPanel]);

  const atCapital = panel === 'shop';
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="council" className="cmp-modal-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPanel('none')}>
          <motion.div className="cmp-card cmp-council" initial={{ y: 30, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="cmp-council-head">
              <div>
                <div className="cmp-kicker">{atCapital ? 'Sunspire · Hall of Dawn' : 'The King’s saddlebag'}</div>
                <h2 className="cmp-title cmp-title-sm">{atCapital ? 'The War Council' : 'Chronicle of the War'}</h2>
              </div>
              <div className="cmp-council-purse">
                <i className="cmp-coin" /> <b>{crowns}</b>
                <button className="cmp-close" onClick={() => setPanel('none')} aria-label="Close">
                  ✕
                </button>
              </div>
            </div>
            <div className="cmp-tabs" role="tablist">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            {tab === 'council' && <Upgrades atCapital={atCapital} />}
            {tab === 'army' && <Army />}
            {tab === 'memorial' && <Memorial />}
            {tab === 'journal' && <Journal />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
