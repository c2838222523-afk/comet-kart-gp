# comet-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/c2838222523-afk/comet-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/c2838222523-afk/comet-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Comet Kart GP** — a tiny grand prix on the Clover Comet Circuit. Eight karts on the grid, three laps, one very smug trophy. You start on pole in the red kart; seven rivals (Pip, Juniper, Mochi, Vesk, Tilda, Orin and Bex) each drive their own line and pace, easing off for bends and using items of their own.

Drive through the glowing **? boxes** to pick up a **Comet Dash** (fiery speed burst), a **Bubble Aegis** (soap-bubble shield that eats one hazard) or a **Peel Slick** (drop it behind you and watch a rival spin). Leaders draw defensive items, the back of the pack draws speed — nobody is safe. Chevron **boost pads** on corner exits give a free shove, and holding a **drift** (Shift) through a bend charges a mini-boost for the straight. Grass is slow, kerbs are friendly, the pond is decorative, and the grandstand crowd bounces the whole race.

Everything is drawn and synthesized in code: canvas art, WebAudio engine hum, countdown lights, lap banners, a live standings tower, minimap, best-lap timing and a results podium. No assets, no libraries, no network.

## Run it

```sh
# play: serve game/ with any static server, then open it in a desktop browser
python3 -m http.server 8080 --directory game
# http://localhost:8080

# hand it in (writes game/, screenshots/ and dossier.json to ./out):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: WASD / arrow keys drive, Space uses your item, Shift drifts, P pauses, M mutes, R restarts. Mouse clicks the start and race-again buttons. Add `?shot=grid`, `?shot=race` or `?shot=final` to drop straight into that moment of a race.

Source layout: `game/src/track.js` (circuit spline + scenery), `karts.js` (physics + rival AI), `items.js` (boxes and hazards), `render.js` (all drawing + HUD), `audio.js` (synthesized sound), `main.js` (race director).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
