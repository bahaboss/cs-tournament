# CS2 Tournament Dashboard

CS2 stilinde, futuristik, doly animirlenen turnir dolandyrysh paneli. **Server yok, build yok, install yok** — HTML/CSS/JS bilen ishleyar, ahli maglumat brauzerinin `localStorage`-yndasaklanar.

## Esasy mumkinchilikler

- **Oyunchylar (Players)** — CRUD, rol (AWPer / Entry / IGL / Support / Lurker), reyting (1-100), W/L/MVP statistikasy, demo doldurmak.
- **Komanda Draft** — 4 rezhim:
  - Akylly balanced (snake draft by rating)
  - Random shuffle
  - Captain pick (snake)
  - Manual
- **Turnir** — 3 format:
  - Single elimination
  - Double elimination (upper + lower bracket + grand final)
  - Round robin (table standings bilen)
- **Match panel** — hasap girizmek, MVP saylamak, K/W/L hasaplama.
- **Map veto** — CS2 kartalary (Mirage, Inferno, Dust 2, Nuke, Ancient, Anubis, Vertigo, Train) bilen ban/pick/decider sekvensi.
- **Hasabat / Dashboard** — janly statistika, top oyunchylar, son matchler, animasiyaly bar charts, karta statistikasy.
- **Eksport / Import** — ahli maglumat JSON gornushinde gocurilip biljek.
- **PWA** — telefona ya-da kompyuter ekranyna gurnap biljek, offline ishleyar.
- **Animasiyalar we sesler** — Web Audio synth bilen UI sesleri, animasiyaly bracket, glassmorphism cards, neon glow.

## Yzgiderli ishlemek

Sebabi taze server gerek dal — `index.html`-y dogrudan brauzerden achmak yeterli. Yone service worker we ES module-larin dogry ishlemegi ushin lokal HTTP server ulanmagy maslahat beryaris:

```bash
# Python ulansan
python3 -m http.server 5173

# Yogsa Node ulansan
npx serve .

# Yogsa istasen
npx http-server -p 5173
```

Soñra `http://localhost:5173` -e gech.

## Dosye / fayllar

```
index.html               — esasy SPA giris (tablar, paneller)
manifest.webmanifest     — PWA manifesty
sw.js                    — service worker (offline cache)
css/
  theme.css              — CSS variables, fontlar, palitra
  layout.css             — topbar, tabs, grid layoutlar
  components.css         — kartlar, buttonlar, modallar, bracket
  animations.css         — keyframes
js/
  app.js                 — main entry, tab routing
  storage.js             — localStorage state manager
  ui.js                  — DOM helpers, modal, toast, confetti, bg grid
  sounds.js              — Web Audio synth-based sound effects
  players.js             — Player CRUD + modal
  teams.js               — Draft algoritmleri + captain pick
  tournament.js          — bracket generator + render
  match.js               — match editor + map veto
  stats.js               — dashboard & stats panel
```

## Brauzer talaplaryndan

- Modern brauzer (Chrome / Edge / Firefox / Safari sonky versiyalary).
- ES modules, `localStorage`, `Web Audio API`, `<canvas>` we `backdrop-filter` ulanylyar.

## Maglumat yapysy

Ahli state shu gornushde `localStorage["cs2td:v1"]`-de saklanar:

```ts
{
  players:    { id, nick, name, role, rating, wins, losses, mvp }[],
  teams:      { id, tag, name, color, players: [playerId] }[],
  matches:    { id, teamA, teamB, scoreA, scoreB, map, mvpId, status, stage, bo, vetoLog, ... }[],
  tournament: { id, format, bo, teams, rounds, lowerRounds, rrTable, champion },
  settings:   { sound, locale, teamSize }
}
```

Eksport edip JSON faylyny saklap bilersin, son shol fayly islan brauzerinde import edip edil shol yagdayda dowam edip bilersin.

## Lisenziya

MIT.
