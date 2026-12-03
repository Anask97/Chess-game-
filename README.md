# Chess Kingdoms: War of Thrones

A cinematic 3D browser chess game with a live gold economy, a card system, and a medieval saga. You play the golden **Kingdom of Aurelia** (White) against the iron **Obsidian Dominion** (Black), an AI opponent.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

## Stack

React + Vite + TypeScript · Three.js via `@react-three/fiber` / `@react-three/drei` · `chess.js` (move legality, check/mate, FEN) · `zustand` (game state) · `framer-motion` (2D UI) · Howler.js (sound).

No art or audio assets are downloaded. The piece models (lathe and extrude geometry), the marble, stone and banner textures, and every sound effect are generated in code at startup.

## How to play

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

- `src/game/`: rules and FEN helpers, card definitions and balance, the minimax engine with alpha-beta pruning (`search.ts`, run in a Web Worker), the AI's card heuristics, the name pools and the chronicle prose.
- `src/store/gameStore.ts`: the turn engine, economy, card resolution and the AI turn.
- `src/three/`: the scene, camera rig, board, pieces, environment and particle effects.
- `src/ui/`: the HUD, the hand of cards, the chronicle, announcements, and the title and victory screens.
- `src/audio/sound.ts`: the procedural sound synthesis played through Howler.
