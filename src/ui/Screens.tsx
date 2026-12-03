import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../store/gameStore';
import { CARDS } from '../game/cards';
import type { FallenRecord } from '../game/types';
import { useCampaign } from '../campaign/store';
import '../campaign/ui/campaign.css';

const GLYPH: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

const TYPE_LABEL: Record<string, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

/** Compact piece card for touch screens (floating 3D tooltips are hidden there). */
export function PieceInfo() {
  const piece = useGame((s) => s.pieces.find((p) => p.id === (s.selectedId ?? s.hoveredId)) ?? null);
  return (
    <AnimatePresence>
      {piece && (
        <motion.div key={piece.id} className={`piece-info ${piece.color === 'w' ? 'tip-w' : 'tip-b'}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <span className="pi-glyph">{GLYPH[piece.type]}</span>
          <div>
            <div className="tip-name">{piece.name}</div>
            <div className="tip-type">
              {piece.temp ? (piece.temp.kind === 'summon' ? 'Conjured Knight' : 'Sellsword') + ` · fades in ${piece.temp.life}` : TYPE_LABEL[piece.type]}
            </div>
            <div className="tip-trait">{piece.trait}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TargetPrompt() {
  const pending = useGame((s) => s.pending);
  const cancel = useGame((s) => s.cancelCard);
  const confirm = useGame((s) => s.confirmCard);
  const pick = useGame((s) => s.pickFallen);
  return (
    <AnimatePresence>
      {pending && (
        <motion.div key="prompt" className="target-prompt" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
          <div className={`tp-card tp-${CARDS[pending.card].kind}`}>{CARDS[pending.card].name}</div>
          <div className="tp-text">{pending.prompt}</div>
          {pending.step === 'pickFallen' && (
            <div className="fallen-pick">
              {pending.fallenOptions?.map((f: FallenRecord) => (
                <button key={f.id} className="fallen-btn" onClick={() => pick(f.id)}>
                  <span className="fb-glyph">{GLYPH[f.type]}</span>
                  <span className="fb-name">{f.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className="tp-actions">
            {pending.step === 'confirm' && (
              <button className="btn btn-gold" onClick={confirm}>
                Play {CARDS[pending.card].name} ({CARDS[pending.card].cost}g)
              </button>
            )}
            <button className="btn btn-ghost" onClick={cancel}>
              Cancel
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FallenList({ list, side }: { list: FallenRecord[]; side: 'w' | 'b' }) {
  const real = list.filter((f) => !f.temp);
  return (
    <div className={`fallen-col fallen-${side}`}>
      <h3>{side === 'w' ? 'Fallen of Aurelia' : 'Fallen of the Dominion'}</h3>
      {real.length === 0 && <div className="muted">None fell.</div>}
      <ul>
        {real.map((f) => (
          <li key={f.id}>
            <span className="fb-glyph">{GLYPH[f.type]}</span>
            <span>
              <b>{f.name}</b>
              <em> — {f.cause}, turn {f.turn}</em>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VictoryScreen() {
  const phase = useGame((s) => s.phase);
  const result = useGame((s) => s.result);
  const sides = useGame((s) => s.sides);
  const battle = useGame((s) => s.battle);
  const start = useGame((s) => s.startGame);
  const resolve = useCampaign((s) => s.resolveBattle);
  const retry = useCampaign((s) => s.retryBattle);
  const toTitle = useCampaign((s) => s.toTitle);
  const campaign = battle?.kind === 'story' || battle?.kind === 'skirmish';
  const won = result?.winner === 'w';
  const lost = result?.winner === 'b';

  let kicker = 'The war is decided';
  let title = won ? 'Aurelia Triumphant' : lost ? 'The Dominion Reigns' : 'A Bitter Stalemate';
  if (campaign && battle) {
    kicker = battle.subtitle ?? battle.title;
    if (battle.kind === 'story') title = won ? `${battle.title} Falls` : lost ? 'The Host Is Thrown Back' : 'Neither Banner Falls';
    else title = won ? 'The Road Is Cleared' : lost ? 'Driven From the Road' : 'A Bloody Standoff';
  }
  const tail = campaign && battle
    ? won
      ? ` — ${battle.enemyCommander} is beaten.`
      : lost
        ? ` — ${battle.enemyCommander} holds the field.`
        : ''
    : won
      ? ' — you are victorious.'
      : lost
        ? ' — you have been defeated.'
        : '';
  return (
    <AnimatePresence>
      {phase === 'over' && result && (
        <motion.div className="victory" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }}>
          <motion.div className="victory-card" initial={{ y: 40, scale: 0.95 }} animate={{ y: 0, scale: 1 }} transition={{ delay: 0.3, duration: 0.8 }}>
            <div className="victory-kicker">{kicker}</div>
            <h1 className={`victory-title ${won ? 'vt-w' : lost ? 'vt-b' : ''}`}>{title}</h1>
            <div className="victory-reason">
              {result.reason}
              {tail}
            </div>
            <p className="victory-saga">{result.saga}</p>
            <div className="victory-stats">
              <div>
                <b>{sides.w.goldEarned}</b> gold earned · <b>{sides.w.cardsPlayed}</b> cards played · <b>{sides.w.captures}</b> captures
              </div>
              <div className="muted">
                Dominion: {sides.b.goldEarned} gold · {sides.b.cardsPlayed} cards · {sides.b.captures} captures
              </div>
            </div>
            {campaign && battle && (
              <p className="victory-spoils">
                {won
                  ? `Spoils of war: ${battle.reward ?? 0} crowns, and a share of the gold taken in the field.`
                  : 'No soldier is lost for good in a defeat. The host can form up and try again at once.'}
              </p>
            )}
            <div className="fallen-grid">
              <FallenList list={sides.w.fallen} side="w" />
              <FallenList list={sides.b.fallen} side="b" />
            </div>
            {campaign ? (
              won ? (
                <div className="victory-actions">
                  <button className="btn btn-gold btn-big" onClick={resolve}>
                    Return to the realm
                  </button>
                </div>
              ) : (
                <div className="victory-actions">
                  <button className="btn btn-gold btn-big" onClick={retry}>
                    Try again
                  </button>
                  <button className="btn btn-ghost" onClick={resolve}>
                    Retreat to the realm
                  </button>
                </div>
              )
            ) : (
              <div className="victory-actions">
                <button className="btn btn-gold btn-big" onClick={() => start(battle ?? undefined)}>
                  New War
                </button>
                <button className="btn btn-ghost" onClick={toTitle}>
                  Main menu
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TitleScreen() {
  const phase = useGame((s) => s.phase);
  const hasSave = useCampaign((s) => s.hasSave);
  const newCampaign = useCampaign((s) => s.newCampaign);
  const continueCampaign = useCampaign((s) => s.continueCampaign);
  const quickBattle = useCampaign((s) => s.quickBattle);
  const [confirming, setConfirming] = useState(false);
  return (
    <AnimatePresence>
      {phase === 'title' && (
        <motion.div className="title-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 1.2 } }}>
          <motion.div className="title-block" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3, duration: 1.2 }}>
            <div className="title-kicker">A tale of gold, steel &amp; sorcery</div>
            <h1 className="title-main">Chess Kingdoms</h1>
            <h2 className="title-sub">War of Thrones</h2>
            <p className="title-blurb">
              Ride out from the golden <b className="gold-t">Kingdom of Aurelia</b> into an open realm held by the <b className="crimson-t">Obsidian Dominion</b>. Six
              strongholds stand between you and the Black Throne. Every soldier has a name, every battle is fought on the board, and every death is remembered.
            </p>
            {confirming ? (
              <div className="title-actions">
                <div className="title-confirm">
                  A war is already under way. Beginning a new campaign will overwrite its chronicle for good.
                  <div className="title-actions-row">
                    <button
                      className="btn btn-gold"
                      onClick={() => {
                        setConfirming(false);
                        newCampaign();
                      }}
                    >
                      Begin anew
                    </button>
                    <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
                      Keep my war
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="title-actions">
                {hasSave && (
                  <motion.button className="btn btn-gold btn-big" onClick={continueCampaign} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
                    Continue Campaign
                  </motion.button>
                )}
                <div className="title-actions-row">
                  <motion.button
                    className={`btn ${hasSave ? 'btn-ghost' : 'btn-gold btn-big'}`}
                    onClick={() => (hasSave ? setConfirming(true) : newCampaign())}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    New Campaign
                  </motion.button>
                  {hasSave && (
                    <button className="btn btn-ghost" onClick={quickBattle}>
                      Quick Battle
                    </button>
                  )}
                </div>
                {!hasSave && (
                  <button className="btn btn-ghost" onClick={quickBattle}>
                    Quick Battle
                  </button>
                )}
              </div>
            )}
            <div className="title-help">
              <div>
                <b>Explore</b> — ride the realm: villages, a shrine, hidden caches, and patrols on the roads.
              </div>
              <div>
                <b>Conquer</b> — storm each stronghold in a battle of living chess. Tap a piece, then a glowing square.
              </div>
              <div>
                <b>Gold &amp; cards</b> — hold the centre and win captures for gold; spend it on Command and Magic cards.
              </div>
              <div>
                <b>Grow</b> — win crowns, raise the War Council in Sunspire, and keep your veterans alive.
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
