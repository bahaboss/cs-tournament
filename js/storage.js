/**
 * Storage module — wraps localStorage with reactive listeners.
 * All state is kept under a single namespaced key so import/export is trivial.
 */

const KEY = "cs2td:v1";

const DEFAULT_STATE = () => ({
  players: [],        // {id, nick, name, role, rating, wins, losses, mvp}
  teams: [],          // {id, tag, name, color, players: [playerId]}
  matches: [],        // {id, teamA, teamB, scoreA, scoreB, map, mvpId, status, stage, bo, vetoLog, createdAt, finishedAt}
  tournament: null,   // {id, format, bo, teams: [teamId], rounds: [[matchId,...],...], lowerRounds: [...], rrTable: {...}, finishedAt}
  settings: {
    sound: true,
    locale: "tk",
    teamSize: 5,
  },
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATE();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_STATE();
    const base = DEFAULT_STATE();
    return {
      players:    Array.isArray(parsed.players)    ? parsed.players    : base.players,
      teams:      Array.isArray(parsed.teams)      ? parsed.teams      : base.teams,
      matches:    Array.isArray(parsed.matches)    ? parsed.matches    : base.matches,
      tournament: parsed.tournament && typeof parsed.tournament === "object" ? parsed.tournament : base.tournament,
      settings: {
        ...base.settings,
        ...(parsed.settings && typeof parsed.settings === "object" ? parsed.settings : {}),
      },
    };
  } catch (e) {
    console.warn("storage: failed to load, resetting", e);
    return DEFAULT_STATE();
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("storage: persist failed", e);
  }
}

export function getState() {
  return state;
}

export function update(mutator) {
  mutator(state);
  persist();
  emit();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const l of listeners) {
    try { l(state); } catch (e) { console.error(e); }
  }
}

export function reset() {
  state = DEFAULT_STATE();
  persist();
  emit();
}

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

export function importJSON(json) {
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== "object") throw new Error("Format yalnysh");
  state = { ...DEFAULT_STATE(), ...parsed, settings: { ...DEFAULT_STATE().settings, ...(parsed.settings || {}) } };
  persist();
  emit();
}

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
