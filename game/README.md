# VALCRUX — Foundry Yard (1v1 tactical shooter)

## Run it (PowerShell)
```powershell
cd "$HOME\OneDrive\Desktop\valcrex\game"
npm install
npm start
```
Then open http://localhost:3000 (the main menu) and press START GAME, or go straight to http://localhost:3000/play/.
Stop the server with Ctrl+C.

- Practice: choose PRACTICE VS BOT.
- Online: one tab presses CREATE PRIVATE ROOM, the other types the code under JOIN ROOM.
  On another PC on your Wi-Fi, use the "On your network" address the server prints.
- Tests: `npm test` (spawn line-of-sight raycasts + bot-vs-bot full matches).

## Files
- `server.js` — HTTP (menu + game) and WebSocket rooms, 30 Hz authoritative tick.
- `shared/sim.js` — match rules: hits, damage, lives, the Core, abilities (server only decides these).
- `shared/map.js` — map, collision, raycasts, bot pathfinding. `shared/weapons.js` — stats, spray patterns.
- `server/bot.js` — practice bot. `public/` — Three.js client, HUD, Web Audio sounds.

## Deploy on Vercel
`vercel.json` in this folder builds the site; set Root Directory to `game` in the Vercel project.
Practice vs bot runs in the browser. For online 1v1, host `server.js` on a Node host and set
`VALCRUX_WS_URL` (wss://.../ws) in Vercel, then redeploy.
