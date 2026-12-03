# Chess Kingdoms: War of Thrones

A cinematic 3D browser game: an open realm you ride across, a six-chapter story campaign, and chess battles fought with a live gold economy, a card system and two armies that shout at each other across the board. You play the King of the golden **Kingdom of Aurelia** (White) against the iron **Obsidian Dominion** (Black), an AI opponent.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

## Stack

React + Vite + TypeScript · Three.js via `@react-three/fiber` / `@react-three/drei` · `chess.js` (move legality, check/mate, FEN) · `zustand` (game and campaign state) · `framer-motion` (2D UI) · Howler.js (sound) · the Web Speech API (spoken lines).

No art or audio assets are downloaded and the game makes no network requests while running. The piece models, the whole open world, the textures, every sound effect and every army shout are generated in code.

## The campaign

**New Campaign** on the title screen starts the war; **Continue Campaign** picks up the save (kept in the browser's `localStorage`, written after every meaningful change); **Quick Battle** is a single standard game against the strongest AI with no consequences.

### The open world

You ride the King out of Sunspire with a column of fourteen soldiers behind him. The realm is one continuous map: farmland and the capital in the south, the river and its bridges, forest to the west, moor and mines to the east, snow and ash in the north, and the Black Throne visible on the horizon from the first minute. Day turns to night as you ride.

- **Strongholds** fly red banners. Ride up, read the briefing and march: the battle is fought on the board. Take one and its banners turn gold and the roads behind it open. Six must fall: Thornfield Crossing, then Blackwood Fort and the Ironmoor Mines, then the Ashen Abbey and Frostgate Keep, then the Black Throne.
- **Dominion patrols** ride loops on the roads. If one spots you it gives chase, and being caught means a skirmish on a small board. Beating a patrol pays crowns and removes it for good.
- **Villages** give crowns to the war once per chapter, the **Shrine of the Dawn** gives a card once per chapter, and **hidden caches** hold crowns and cards. Found cards go into your next opening hand.
- **People** (the Marshal, the Chronicler, a miller, a fisherwoman, a hermit, a deserter) have something new to say as the war moves on, including hints about caches and patrols.
- Your soldiers talk as they march. What they say depends on where you are, the time of day and how the war is going.

### Controls

| | Keyboard and mouse | Touch |
|---|---|---|
| Ride | `W A S D` or arrow keys | Thumb-stick, lower left |
| Gallop | Hold `Shift` | Gallop button, or push the stick to its edge |
| Ride to a spot | Click the ground | Tap the ground |
| Look around | Drag | Drag |
| Zoom | Mouse wheel | Pinch |
| Interact (attack, enter, talk) | `E`, `Enter` or `Space`, or click the prompt | Tap the prompt |
| Full map | `M`, or click the minimap | Tap the minimap |
| Dialogue | `Space` / `Enter` / `E` to continue, `Esc` to skip | Tap to continue, Skip button |
| Battle | Click a piece, then a glowing square. Drag to orbit, wheel to zoom | Tap a piece, then a square. Drag and pinch |

### Story and progression

The story runs over six chapters, each with an introduction spoken by both sides, a victory scene and a journal entry, and it ends with a proper epilogue and credits that name the soldiers who fell and the founders who lived. Your sixteen pieces are persistent, named soldiers. Those who survive gain battle experience. Those who fall in a victory are carved on the memorial wall and replaced by a named recruit. A defeat, a draw or a retreat costs a few crowns and nothing else, and you can try again at once.

Crowns are spent at the **War Council** in Sunspire:

| Upgrade | Levels (crowns) | Effect |
|---|---|---|
| Royal War Chest | 30 / 60 / 100 | +3 starting gold per level in every battle |
| Quartermaster | 40 / 90 | An extra Command card in the opening hand; at level 2 a Magic card as well |
| Veterans' Hall | 35 / 80 | +1 starting gold per level for every 4 soldiers who have survived two battles |
| Royal Scouts | 25 / 70 | Level 1: the map shows caches and patrols. Level 2: the Dominion starts each battle with 3 less gold |
| Field Chapel | 45 / 100 | After each victory, one fallen soldier per level is saved |

The enemy grows with the chapters: Thornfield is a thin garrison with no queen led by a green captain (search depth 1, no cards); the Black Throne is a full army with a full treasury at depth 3.

### Voices and sound

- **Spoken lines** use the browser's built-in speech synthesis (Web Speech API) with a different pitch, pace and voice for kings, queens, knights, priests, soldiers, villagers and the Dominion. Dialogue is read aloud line by line, soldiers call out on the march, and pieces answer orders, boast over captures and mourn the fallen by name in battle. Every spoken line is also shown as text (speech bubbles and a subtitle ticker), so nothing is lost on a browser without speech voices.
- **Army sounds** (war cries, cheers, groans, jeers, shield-beating, marching, hooves, horns) are synthesised from layered formant voices and work everywhere.
- **Ambience** cross-fades between wind and birdsong in the realm and war drums on the board.
- The 🔊 button (in the realm's objective bar and the battle HUD) mutes everything: effects, ambience, army sounds and speech.

## How to play a battle

- **Move:** tap or click a piece. It lifts and its legal squares glow. Tap a glowing square to move. Red rings mark captures.
- **Characters:** every piece has a name and a trait. Hover a piece (or tap it on mobile) to read them. When a piece falls, its death line is announced.
- **War Chronicle:** the side panel tells the match as prose. On mobile, open it with the 📜 button.
- **Gold:** at the end of each of your turns you earn +1 for surviving, +1 per centre square (d4/e4/d5/e5) you occupy, and spoils for captures (pawn 2, knight/bishop 5, rook 8, queen 14). The AI earns gold the same way.
- **Cards:** you start with one card and draw one every 3 turns, up to a hand of 3. You can play one card per turn. Cards you can't afford are dimmed.

| Card | Type | Cost | Effect |
|---|---|---|---|
| Fortify | Command | 8 | One of your pieces can't be captured on the enemy's next turn |
| Rally | Command | 9 | A pawn charges up to 2 extra squares forward (uses your move) |
| Ambush | Command | 10 | A temporary sellsword (moves as a pawn) appears in your half for 2 turns |
| Ransom | Command | 17 | Return a fallen piece to a safe square near your lines |
| Divine Shield | Magic | 19 | Your back-rank pieces can't be captured on the enemy's next turn |
| Firestorm | Magic | 21 | Destroy a random enemy pawn |
| Summon Knight | Magic | 23 | A spectral knight appears in your half for 3 turns |
| Freeze | Magic | 26 | The enemy loses their next move (the ice shatters if their king is in check) |
| Teleport | Magic | 28 | Move one of your pieces to any empty square (uses your move) |

## Rules integrity

Every card effect is checked against chess.js before it is applied (`src/game/rules.ts`):

- The side that is not to move is never left in check.
- A card can't put your own king in check.
- Pawns never appear on the first or last rank.
- Castling rights are stripped when a king or rook is moved or teleported.
- En passant is cleared after a card changes the board.
- The side to move always has at least one legal move after a free card action.

Shields only filter captures when the defender has another legal move, so they can never block a forced mate. Temporary pieces that would expose a king when they vanish stay on the board one extra turn.

## Code map

- `src/App.tsx`: routes between the title, the realm, a battle and the ending. Only one WebGL canvas is mounted at a time.
- `src/game/`: rules and FEN helpers, card definitions and balance, the minimax engine with alpha-beta pruning (`search.ts`, run in a Web Worker), the AI's card heuristics, the name pools, the chronicle prose, and `events.ts`, the event bus the battle store emits on (battle start, select, move, capture, check, card, game over).
- `src/store/gameStore.ts`: the turn engine, economy, card resolution and the AI turn. `startGame(config)` stages any battle from a `BattleConfig` (starting FEN, AI depth, gold, extra cards, named roster, theme).
- `src/campaign/`: the war beyond one battle.
  - `types.ts`: the shared contracts (`BattleConfig`, world data shapes, `CampaignState`).
  - `worldData.ts`: geography: locations, roads, river, patrol routes, people and caches.
  - `story.ts`: the chapters, every dialogue scene, battle and skirmish setups, upgrades and the epilogue.
  - `store.ts`: `useCampaign`: progression, the save file, rewards and casualties, and the hand-off to and from the battle store.
  - `ui/`: the objective bar, dialogue box, briefing, War Council, battle report, help card and the ending.
- `src/world/`: the open world.
  - `Overworld.tsx`: the canvas and all input (keyboard, pointer, pinch, wheel).
  - `core.ts`: the height field, biomes, roads, river, colliders, time of day and the shared runtime state.
  - `Terrain.tsx`, `Sky.tsx`, `Landmarks.tsx`, `build.ts`: ground, water, instanced trees and grass, day and night, and the ten landmarks.
  - `Hero.tsx`, `Sim.tsx`: the King on horseback, movement, the chase camera and interaction detection.
  - `Actors.tsx`, `barks.ts`: the army column, patrols, villagers, animals, carts, caches and what the soldiers say.
  - `Hud.tsx`: minimap, objective arrow, clock, interaction prompt, thumb-stick and world-anchored labels and speech bubbles.
- `src/three/`: the battle scene: camera rig, board, pieces, environment and particle effects.
  - `battlelife/`: the two spectating armies (`Armies.tsx`), the six battlefield themes (`themes.ts`, `ThemeProps.tsx`), and the director that turns game events into speech bubbles, voices and crowd reactions (`director.ts`, `barks.ts`, `life.ts`).
- `src/voice/`: `voice.ts` (speech synthesis with per-role voices, plus `shout`) and `crowd.ts` (the synthesised army sounds).
- `src/ui/`: the battle HUD, the hand of cards, the chronicle, announcements, and the title and victory screens.
- `src/audio/sound.ts`: the procedural sound effects and the two ambience loops, played through Howler.

For debugging, the browser console exposes `window.__game` and `window.__campaign` (the two stores), `window.__world` while riding (teleport, time of day, render stats) and `window.__barks` in battle.
