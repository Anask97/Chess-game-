/** The finale: shown when the Black Throne falls. */
import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useCampaign, type Soldier } from '../store';
import { EPILOGUE } from '../story';
import { PATROLS, CHESTS } from '../worldData';
import { shout } from '../../voice/voice';

const GLYPH: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

export function EndingScreen() {
  const veterans = useCampaign((s) => s.veterans);
  const memorial = useCampaign((s) => s.memorial);
  const won = useCampaign((s) => s.battlesWon);
  const lost = useCampaign((s) => s.battlesLost);
  const stats = useCampaign((s) => s.stats);
  const renown = useCampaign((s) => s.renown);
  const patrols = useCampaign((s) => s.defeatedPatrols);
  const chests = useCampaign((s) => s.openedChests);
  const toTitle = useCampaign((s) => s.toTitle);
  const scroller = useRef<HTMLDivElement>(null);
  const king = veterans.wke1?.name ?? 'The King';
  const kingShort = veterans.wke1?.short ?? 'the King';
  const steadfast = Object.entries(veterans)
    .filter(([id, v]) => id !== 'wke1' && (v as Soldier).founder && v.battles > 0)
    .sort((a, b) => b[1].battles - a[1].battles)
    .map(([id, v]) => ({ id, ...v }));

  // a slow credits roll that yields the moment the reader takes over
  useEffect(() => {
    shout('cheer', 0.8);
    const el = scroller.current;
    if (!el) return;
    let raf = 0;
    let auto = true;
    let pos = 0;
    const startAt = performance.now() + 5000;
    const stop = () => {
      auto = false;
    };
    const tick = (t: number) => {
      if (!auto) return;
      if (t > startAt) {
        pos += 0.45;
        el.scrollTop = pos;
        if (pos >= el.scrollHeight - el.clientHeight) auto = false;
      } else pos = el.scrollTop;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    el.addEventListener('wheel', stop, { passive: true });
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('wheel', stop);
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop);
    };
  }, []);

  const rideOn = () => useCampaign.setState({ screen: 'world', dialogue: null, panel: 'none', prompt: null, lastReport: null });
  const rise = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.6 + i * 0.7, duration: 1.1 } });

  return (
    <motion.div className="cmp-ending" ref={scroller} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.6 }}>
      <div className="cmp-ending-sun" />
      <div className="cmp-ending-inner">
        <motion.div className="cmp-kicker" {...rise(0)}>
          The War of Thrones is ended
        </motion.div>
        <motion.h1 className="cmp-ending-title" {...rise(0.5)}>
          The Long Dawn
        </motion.h1>
        <motion.div className="cmp-ending-sub" {...rise(1)}>
          {king}, who did not sit
        </motion.div>

        <div className="cmp-ending-prose">
          {EPILOGUE.map((p, i) => (
            <motion.p key={i} {...rise(2 + i)}>
              {p.replaceAll('{king}', kingShort)}
            </motion.p>
          ))}
        </div>

        <motion.div className="cmp-ending-rule" {...rise(7)}>
          ❦
        </motion.div>

        <motion.div className="cmp-journal-stats cmp-ending-stats" {...rise(7.5)}>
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
            <b>{stats.enemySlain}</b>
            <span>foes felled</span>
          </div>
          <div>
            <b>{memorial.length}</b>
            <span>names on the wall</span>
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
        </motion.div>

        <motion.section className="cmp-ending-roll" {...rise(8.5)}>
          <h3>The fallen, remembered</h3>
          {memorial.length === 0 ? (
            <p className="cmp-roll-none">The memorial wall is bare. Not one soldier of Aurelia was lost in a battle won. The chronicle has no precedent for it.</p>
          ) : (
            <ul>
              {memorial.map((m, i) => (
                <li key={i}>
                  <span className="cmp-glyph">{GLYPH[m.type]}</span>
                  <b>{m.name}</b>
                  <em>{m.battle}</em>
                </li>
              ))}
            </ul>
          )}
        </motion.section>

        <motion.section className="cmp-ending-roll" {...rise(9.5)}>
          <h3>Those who saw it through</h3>
          {steadfast.length === 0 ? (
            <p className="cmp-roll-none">None who marched from Sunspire on the first day stood in the black hall on the last, save the King. The line was held by those who took their places.</p>
          ) : (
            <ul>
              {steadfast.map((v) => (
                <li key={v.id}>
                  <span className="cmp-glyph gold">{GLYPH[v.id.charAt(1)]}</span>
                  <b>{v.name}</b>
                  <em>{v.battles} battles, and home again</em>
                </li>
              ))}
            </ul>
          )}
        </motion.section>

        <motion.section className="cmp-ending-credits" {...rise(10.5)}>
          <div className="cmp-credit-title">Chess Kingdoms</div>
          <div className="cmp-credit-sub">War of Thrones</div>
          <p>As set down by Sister Wren, Royal Chronicler, in the first year of the long dawn.</p>
          <p>With the Kingdom of Aurelia · the Obsidian Dominion · the people of Millbrook and Hollowmere</p>
          <p>And every soldier, by name.</p>
        </motion.section>

        <motion.div className="cmp-actions cmp-ending-actions" {...rise(11)}>
          <button className="btn btn-gold btn-big" onClick={rideOn}>
            Ride on
          </button>
          <button className="btn btn-ghost" onClick={toTitle}>
            Main menu
          </button>
        </motion.div>
        <div className="cmp-ending-note">The realm remains open: patrols to rout, caches to find, villages to visit.</div>
      </div>
    </motion.div>
  );
}
