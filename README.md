# TAG

Real-time multiplayer platform chasing game for 2–8 players. Requires Node.js 22.12 or newer.

## Run

    npm install
    npm run dev

Open http://localhost:5173. The server runs on port 3001.

## Check

    npm run build   # type check, tests and production build

## Layout

- `client/` Phaser 3 + Vite
- `server/` Node.js + Socket.IO
- `shared/` event contract, types and constants used by both

## Status

All 9 roadmap phases are built; the game has not been deployed yet (see DEPLOY.md). Sound and music are generated in the browser; arenas are in `shared/src/maps`. Abilities are listed in `shared/src/abilities.ts`; press Shift or E, or the button, to use yours. Effect durations and odds are in `shared/src/effects.ts`. Rules are tuned in `RULES` in `shared/src/constants.ts`. To try rooms, open two browser tabs, create a room in one and join with its code in the other. The dev-only practice arena has the single-player movement: run with A/D or the arrows, and jump with Space, W or Up.
On a touch screen, use your left thumb to run and the Jump button to jump.

The game was first specified as top-down with no gravity. It is now a side-view platformer, by
choice, which replaces the movement and arena parts of that specification.

## Box placement

The host chooses where mystery boxes appear: at random spots, or **In your path**, where they pop up just ahead of running players and vanish after a few seconds if dodged. Path mode ignores the random spawn interval; its timing is in `PATH_BOXES` (`shared/src/constants.ts`).

## Characters

Players pick one of six characters (Sprout, Fox, Frog, Bot, Cat, Ghost) on the menu or in the lobby. They only change looks. All art is drawn in code (`client/src/art`), at the screen's own resolution, so there are no image files.
