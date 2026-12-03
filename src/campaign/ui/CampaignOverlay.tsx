/**
 * DOM overlay for the overworld: objective bar, dialogue, attack briefing,
 * War Council, battle report, toasts and the first-ride help card.
 * The top-right and bottom-left corners are left free for the world's own controls.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCampaign } from '../store';
import { useGame } from '../../store/gameStore';
import { speak } from '../../voice/voice';
import { LOCATIONS } from '../worldData';
import { ACT_TITLES, CHAPTER_BY_LOCATION, conqueredCount, voiceRoleFor } from '../story';
import { BALANCE, CARDS } from '../../game/cards';
import { WarCouncil } from './WarCouncil';
import './campaign.css';

export { EndingScreen } from './Ending';

export const PIECE_GLYPH: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

// ------------------------------------------------------------------ objective bar

function ObjectiveBar({ onHelp }: { onHelp: () => void }) {
  const locations = useCampaign((s) => s.locations);
  const objective = useCampaign((s) => s.objective);
  const crowns = useCampaign((s) => s.crowns);
  const renown = useCampaign((s) => s.renown);
  const stash = useCampaign((s) => s.cardStash);
  const setPanel = useCampaign((s) => s.setPanel);
  const toTitle = useCampaign((s) => s.toTitle);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const [menu, setMenu] = useState(false);
  const n = conqueredCount(locations);
  const ended = n >= 6;
  return (
    <motion.div className="cmp-bar" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.6 }}>
      <button className="cmp-chip cmp-chip-icon cmp-mute" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} title={muted ? 'Unmute' : 'Mute'}>
        {muted ? '🔇' : '🔊'}
      </button>
      <div className="cmp-bar-chapter">
        {ended ? 'Epilogue' : `Chapter ${n + 1}`} <span>· {ACT_TITLES[Math.min(n, ACT_TITLES.length - 1)]}</span>
      </div>
      <div className="cmp-bar-objective">{objective}</div>
      <div className="cmp-bar-row">
        <span className="cmp-stat" title="Crowns">
          <i className="cmp-coin" />
          <b>{crowns}</b>
        </span>
        <span className="cmp-stat" title="Renown">
          <i className="cmp-star">★</i>
          <b>{renown}</b>
        </span>
        {stash.length > 0 && (
          <span className="cmp-stat" title={`Found cards, kept for your next stronghold assault: ${stash.map((c) => CARDS[c].name).join(', ')}`}>
            <i className="cmp-cardpip" />
            <b>{stash.length}</b>
          </span>
        )}
        <span className="cmp-bar-gap" />
        <button className="cmp-chip" onClick={() => setPanel('journal')}>
          Journal
        </button>
        <button className="cmp-chip" onClick={() => setMenu((m) => !m)} aria-label="Menu">
          Menu
        </button>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.div className="cmp-menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <button
              onClick={() => {
                setMenu(false);
                setPanel('memorial');
              }}
            >
              Army &amp; memorial
            </button>
            <button
              onClick={() => {
                setMenu(false);
                onHelp();
              }}
            >
              How to play
            </button>
            <button
              onClick={() => {
                setMenu(false);
                toTitle();
              }}
            >
              Save &amp; quit to title
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ------------------------------------------------------------------ dialogue

function DialogueBox() {
  const dialogue = useCampaign((s) => s.dialogue);
  const advance = useCampaign((s) => s.advanceDialogue);
  const skip = useCampaign((s) => s.skipDialogue);
  const line = dialogue ? dialogue.scene.lines[dialogue.index] : null;
  const lineKey = dialogue ? `${dialogue.scene.id}:${dialogue.index}` : '';
  const [shown, setShown] = useState(0);
  const shownRef = useRef(0);
  const total = line ? line.text.length : 0;

  // typewriter + voice, restarted for every line
  useEffect(() => {
    if (!line) return;
    shownRef.current = 0;
    setShown(0);
    speak(line.text, { role: voiceRoleFor(line), polite: false });
    const len = line.text.length;
    const t = window.setInterval(() => {
      shownRef.current = Math.min(len, shownRef.current + 2);
      setShown(shownRef.current);
      if (shownRef.current >= len) window.clearInterval(t);
    }, 22);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey]);

  const next = () => {
    if (!line) return;
    if (shownRef.current < line.text.length) {
      shownRef.current = line.text.length;
      setShown(line.text.length);
    } else advance();
  };
  const nextRef = useRef(next);
  nextRef.current = next;

  const active = !!dialogue;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyE') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) nextRef.current();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        skip();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, skip]);

  return (
    <AnimatePresence>
      {dialogue && line && (
        <motion.div key="dlg" className="cmp-dialogue-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={next}>
          <motion.div
            className={`cmp-dialogue cmp-side-${line.side}`}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
          >
            <motion.div key={line.speaker} className="cmp-portrait" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
              <span>{line.portrait ?? '♟'}</span>
            </motion.div>
            <div className="cmp-dialogue-body">
              <div className="cmp-speaker">{line.speaker}</div>
              <div className="cmp-line">
                {line.text.slice(0, shown)}
                <span className="cmp-line-ghost">{line.text.slice(shown)}</span>
              </div>
              <div className="cmp-dialogue-foot">
                <span className="cmp-progress">
                  {dialogue.index + 1} / {dialogue.scene.lines.length}
                </span>
                <span className={`cmp-continue ${shown >= total ? 'ready' : ''}`}>
                  <span className="cmp-desk">Space / Enter to continue</span>
                  <span className="cmp-touch">Tap to continue</span> ▸
                </span>
                <button
                  className="cmp-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    skip();
                  }}
                >
                  Skip
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ attack briefing

function Briefing() {
  const prompt = useCampaign((s) => s.prompt);
  const dialogue = useCampaign((s) => s.dialogue);
  const upgrades = useCampaign((s) => s.upgrades);
  const stash = useCampaign((s) => s.cardStash);
  const veterans = useCampaign((s) => s.veterans);
  const confirm = useCampaign((s) => s.confirmAttack);
  const cancel = useCampaign((s) => s.cancelPrompt);
  const loc = prompt ? LOCATIONS.find((l) => l.id === prompt.locationId) : undefined;
  const ch = prompt ? CHAPTER_BY_LOCATION[prompt.locationId] : undefined;
  const open = !!prompt && !dialogue && !!loc && !!ch;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) confirm();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, confirm, cancel]);

  const seasoned = Object.values(veterans).filter((v) => v.battles >= 2).length;
  const gold = ch ? ch.battle.playerStartGold + 3 * upgrades.warchest + upgrades.veterans * Math.floor(seasoned / 4) : 0;
  const quarter = Math.min(2, upgrades.quartermaster);
  const found = stash.slice(0, Math.max(0, BALANCE.handMax - quarter));
  const cards = quarter + found.length;
  const locations = useCampaign((s) => s.locations);
  const scouted = upgrades.scouts >= 2;
  const foeGold = ch ? Math.max(0, ch.battle.enemyStartGold - (scouted ? 3 : 0)) : 0;
  return (
    <AnimatePresence>
      {open && loc && ch && (
        <motion.div key="brief" className="cmp-modal-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="cmp-card cmp-brief" initial={{ y: 30, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }}>
            <div className="cmp-kicker">
              Chapter {conqueredCount(locations) + 1} · {ch.title}
            </div>
            <h2 className="cmp-title">{loc.name}</h2>
            <div className="cmp-brief-foe">
              <span className="cmp-brief-glyph">{ch.intro.find((l) => l.side === 'dominion')?.portrait ?? '♚'}</span>
              <div>
                <div className="cmp-brief-name">{ch.commander}</div>
                <div className="cmp-brief-sub">{ch.commanderTitle}</div>
              </div>
            </div>
            <p className="cmp-prose">{ch.briefing}</p>
            <div className="cmp-brief-grid">
              <div>
                <label>Danger</label>
                <div className="cmp-pips" aria-label={`Difficulty ${ch.difficulty} of 5`}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <i key={i} className={i <= ch.difficulty ? 'on' : ''} />
                  ))}
                </div>
                <small>{ch.difficultyLabel}</small>
              </div>
              <div>
                <label>Enemy host</label>
                <div className="cmp-brief-val">{ch.enemyForce}</div>
                <small>
                  {foeGold === 0 ? 'opens with no gold' : `opens with ${foeGold} gold`}
                  {scouted && ch.battle.enemyStartGold > 0 ? ` (your scouts took ${ch.battle.enemyStartGold - foeGold})` : ''}
                </small>
              </div>
              <div>
                <label>Spoils</label>
                <div className="cmp-brief-val">
                  <i className="cmp-coin" /> {ch.reward} crowns
                </div>
                <small>plus a share of gold won in the field</small>
              </div>
              <div>
                <label>Your host</label>
                <div className="cmp-brief-val">
                  {gold} gold · {cards} extra {cards === 1 ? 'card' : 'cards'}
                </div>
                <small>{found.length > 0 ? `carrying ${found.map((c) => CARDS[c].name).join(', ')} · spent only if you win` : 'all sixteen take the field'}</small>
              </div>
            </div>
            <div className="cmp-actions">
              <button className="btn btn-gold btn-big" onClick={confirm}>
                March to battle
              </button>
              <button className="btn btn-ghost" onClick={cancel}>
                Not yet
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ battle report

function Report() {
  const report = useCampaign((s) => s.lastReport);
  const detail = useCampaign((s) => s.reportDetail);
  const dialogue = useCampaign((s) => s.dialogue);
  const dismiss = useCampaign((s) => s.dismissReport);
  const open = !!report && !dialogue;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) dismiss();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, dismiss]);
  const heading = !detail
    ? report?.won
      ? 'Victory'
      : 'Defeat'
    : detail.outcome === 'victory'
      ? detail.kind === 'story'
        ? 'Stronghold taken'
        : 'Patrol routed'
      : detail.outcome === 'draw'
        ? 'A bloody stalemate'
        : detail.outcome === 'retreat'
          ? 'The host withdraws'
          : 'The day is lost';
  return (
    <AnimatePresence>
      {open && report && (
        <motion.div key="report" className="cmp-modal-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className={`cmp-card cmp-report ${report.won ? 'won' : 'lost'}`} initial={{ y: 30, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }}>
            <div className="cmp-kicker">Battle report · {report.title}</div>
            <h2 className={`cmp-title ${report.won ? '' : 'cmp-title-red'}`}>{heading}</h2>
            {detail && <p className="cmp-prose">{detail.note}</p>}
            <div className="cmp-report-stats">
              <span>
                <i className="cmp-coin" /> <b>{report.crowns >= 0 ? `+${report.crowns}` : report.crowns}</b> crowns
              </span>
              {detail && detail.renown > 0 && (
                <span>
                  <i className="cmp-star">★</i> <b>+{detail.renown}</b> renown
                </span>
              )}
              {detail && <span className="muted">{detail.reason}</span>}
            </div>
            {detail && detail.unlocked.length > 0 && (
              <div className="cmp-unlocked">
                {detail.unlocked.map((u) => (
                  <div key={u}>The road to {u} lies open.</div>
                ))}
              </div>
            )}
            {report.won && detail && (
              <div className="cmp-casualties">
                <h3>The butcher’s bill</h3>
                {detail.casualties.length === 0 && <div className="muted">Not one of your soldiers fell. Sister Wren puts down her chisel.</div>}
                <ul>
                  {detail.casualties.map((c) => (
                    <li key={c.name} className={c.fate}>
                      <span className="cmp-glyph">{PIECE_GLYPH[c.type]}</span>
                      <span>
                        <b>{c.name}</b>
                        {c.fate === 'saved' ? (
                          <em> — struck down, but carried to the field chapel. Returns to the ranks.</em>
                        ) : (
                          <>
                            <em> — {c.cause}. Named on the memorial wall.</em>
                            {c.replacedBy && <span className="cmp-replaced">{c.type === 'q' ? `Her banner passes to ${c.replacedBy}.` : `Their place is taken by ${c.replacedBy}.`}</span>}
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!report.won && <div className="cmp-kind muted">No soldier was lost for good. The host stands ready to try again.</div>}
            <div className="cmp-actions">
              <button className="btn btn-gold" onClick={dismiss}>
                Ride on
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ help + toasts

function HelpCard({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="help" className="cmp-modal-layer cmp-modal-clear" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="cmp-card cmp-help" initial={{ y: 30, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }}>
            <div className="cmp-kicker">The realm is yours to ride</div>
            <h2 className="cmp-title">How to wage this war</h2>
            <ul className="cmp-help-list">
              <li>
                <b>Ride</b>
                <span>W A S D or the arrow keys, and hold Shift to gallop. On a touch screen, use the thumb-stick in the lower left. You can also click or tap the ground to ride there.</span>
              </li>
              <li>
                <b>Look</b>
                <span>Drag to turn the view, scroll or pinch to zoom. Tap the map in the corner (M on a keyboard) to see the whole realm.</span>
              </li>
              <li>
                <b>Act</b>
                <span>Ride up to a place or a person and use the prompt that appears (E on a keyboard).</span>
              </li>
              <li>
                <b>Conquer</b>
                <span>Dominion strongholds fly red banners. Ride in, hear the briefing, and fight the battle on the board. Six must fall.</span>
              </li>
              <li>
                <b>Prepare</b>
                <span>Spend crowns at the War Council in Sunspire. Villages, the shrine and hidden caches all help the cause.</span>
              </li>
              <li>
                <b>Beware</b>
                <span>Patrols on the roads will give battle if they catch you. Beating one pays crowns and clears the road for good.</span>
              </li>
            </ul>
            <div className="cmp-actions">
              <button className="btn btn-gold" onClick={onClose}>
                To the saddle
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Toasts() {
  const toasts = useCampaign((s) => s.toasts);
  return (
    <div className="cmp-toasts">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} className="cmp-toast" layout initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, y: -10 }}>
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ root

export function CampaignOverlay() {
  const helpSeen = useCampaign((s) => !!s.flags.help_seen);
  const dialogue = useCampaign((s) => s.dialogue);
  const report = useCampaign((s) => s.lastReport);
  const prompt = useCampaign((s) => s.prompt);
  const panel = useCampaign((s) => s.panel);
  const setFlag = useCampaign((s) => s.setFlag);
  const [helpAsked, setHelpAsked] = useState(false);
  const quiet = !dialogue && !report && !prompt && panel === 'none';
  const helpOpen = quiet && (helpAsked || !helpSeen);
  return (
    <div className="cmp-root">
      <ObjectiveBar onHelp={() => setHelpAsked(true)} />
      <Toasts />
      <WarCouncil />
      <Briefing />
      <Report />
      <HelpCard
        open={helpOpen}
        onClose={() => {
          setHelpAsked(false);
          setFlag('help_seen');
        }}
      />
      <DialogueBox />
    </div>
  );
}
