/**
 * Tournament module — single elim, double elim, round robin.
 * Bracket rendering as a flex column layout (no canvas — fully scalable).
 */

import { getState, update, uid } from "./storage.js";
import { el, clear, toast, confetti } from "./ui.js";
import { sfx } from "./sounds.js";
import { openMatchEditor } from "./match.js";

export function generateBracket({ format, bo }) {
  const s = getState();
  if (s.teams.length < 2) {
    toast("In azyndan 2 komanda gerek", "error");
    sfx.error();
    return;
  }

  const teamIds = s.teams.map((t) => t.id);
  const matches = [];
  const rounds = [];
  const lowerRounds = [];
  let rrTable = null;

  if (format === "single") {
    buildSingleElim(teamIds, bo, matches, rounds);
  } else if (format === "double") {
    buildDoubleElim(teamIds, bo, matches, rounds, lowerRounds);
  } else if (format === "rr") {
    rrTable = buildRoundRobin(teamIds, bo, matches, rounds);
  }

  update((st) => {
    st.matches = matches;
    st.tournament = {
      id: uid("tn"),
      format,
      bo,
      teams: teamIds,
      rounds,
      lowerRounds,
      rrTable,
      createdAt: Date.now(),
      finishedAt: null,
      champion: null,
    };
  });

  sfx.bracket();
  toast(`Bracket doredildi — ${matches.length} match`, "success");
}

export function resetBracket() {
  update((s) => { s.matches = []; s.tournament = null; });
  toast("Bracket pozuldy", "info");
}

/* ------------------------------------------------------------ */
/* Builders                                                      */
/* ------------------------------------------------------------ */

function nextPow2(n) { let p = 1; while (p < n) p *= 2; return p; }

function newMatch(teamA, teamB, stage, bo) {
  return {
    id: uid("m"),
    teamA: teamA || null,
    teamB: teamB || null,
    scoreA: 0,
    scoreB: 0,
    map: null,
    mvpId: null,
    status: teamA && teamB ? "ready" : "waiting",
    stage,
    bo,
    bracket: "upper",
    vetoLog: [],
    nextWinnerMatch: null,
    nextLoserMatch: null,
    winnerSlot: "A",
    loserSlot: "A",
    createdAt: Date.now(),
    finishedAt: null,
  };
}

function buildSingleElim(teamIds, bo, matches, rounds) {
  const size = nextPow2(teamIds.length);
  const seeded = [...teamIds];
  // BYEs as nulls
  while (seeded.length < size) seeded.push(null);

  const totalRounds = Math.log2(size);

  // Round 1
  const roundOne = [];
  for (let i = 0; i < size; i += 2) {
    const a = seeded[i];
    const b = seeded[i + 1];
    let stage;
    if (size === 2) stage = "Final";
    else if (size === 4) stage = "Semi-final";
    else if (size === 8) stage = "Quarter-final";
    else stage = `Round 1 / 1/${size / 2}`;
    const m = newMatch(a, b, stage, bo);
    // If one is null (BYE), auto-advance
    if (a && !b) { m.status = "bye"; }
    if (!a && b) { m.status = "bye"; }
    matches.push(m);
    roundOne.push(m.id);
  }
  rounds.push(roundOne);

  // Subsequent rounds — placeholder matches
  let prev = roundOne;
  for (let r = 1; r < totalRounds; r++) {
    const next = [];
    for (let i = 0; i < prev.length; i += 2) {
      const sz = size / Math.pow(2, r + 1);
      let stage;
      if (sz === 1) stage = "Final";
      else if (sz === 2) stage = "Semi-final";
      else if (sz === 4) stage = "Quarter-final";
      else stage = `Round ${r + 1}`;
      const m = newMatch(null, null, stage, bo);
      matches.push(m);
      // link previous matches
      const m1 = matches.find((x) => x.id === prev[i]);
      const m2 = matches.find((x) => x.id === prev[i + 1]);
      if (m1) { m1.nextWinnerMatch = m.id; m1.winnerSlot = "A"; }
      if (m2) { m2.nextWinnerMatch = m.id; m2.winnerSlot = "B"; }
      next.push(m.id);
    }
    rounds.push(next);
    prev = next;
  }

  // Auto-resolve BYEs
  for (const m of matches) {
    if (m.status === "bye") {
      const winner = m.teamA || m.teamB;
      advanceWinner(matches, m, winner);
      m.status = "done";
      m.finishedAt = Date.now();
    }
  }
}

function buildDoubleElim(teamIds, bo, matches, rounds, lowerRounds) {
  // Simplified double elim with proper feed for up to 16 teams.
  buildSingleElim(teamIds, bo, matches, rounds);

  // Build a lower bracket as a sequential chain. For each match (except final)
  // losers fall into lower bracket. Final lower-bracket winner plays Grand Final.
  const size = nextPow2(teamIds.length);
  if (size < 4) return; // no lower bracket for <4

  const upperRoundsCount = Math.log2(size);

  // Lower bracket rounds: 2 * (upperRounds - 1)
  // Simpler approach: stack losers in a chain — single elim losers' bracket.
  const lowerMatches = [];

  // For each round of upper bracket, gather losers
  // Lower bracket: Round 1 pairs losers of upper R1, then winner faces loser of upper R2, etc.
  let currentParticipants = []; // match ids from upper that feed into this lower round
  let lrIdx = 0;
  // Iterate upper rounds except the upper final — the upper-final loser feeds into
  // the last lower-bracket round (LB Final). The grand final is built separately.
  for (let r = 0; r < upperRoundsCount - 1; r++) {
    const upperRound = rounds[r];
    if (r === 0) {
      // Pair losers of upper R1
      const pairs = [];
      for (let i = 0; i < upperRound.length; i += 2) {
        const lm = newMatch(null, null, `LB R${lrIdx + 1}`, bo);
        lm.bracket = "lower";
        matches.push(lm);
        lowerMatches.push(lm.id);
        // Loser of upperRound[i] -> A slot, loser of upperRound[i+1] -> B slot
        const u1 = matches.find((x) => x.id === upperRound[i]);
        const u2 = matches.find((x) => x.id === upperRound[i + 1]);
        if (u1) { u1.nextLoserMatch = lm.id; u1.loserSlot = "A"; }
        if (u2) { u2.nextLoserMatch = lm.id; u2.loserSlot = "B"; }
        pairs.push(lm.id);
      }
      lowerRounds.push(pairs);
      currentParticipants = pairs;
      lrIdx++;
    } else {
      // Combine current lower bracket winners with losers from upper round r
      const next = [];
      for (let i = 0; i < currentParticipants.length; i++) {
        const lm = newMatch(null, null, `LB R${lrIdx + 1}`, bo);
        lm.bracket = "lower";
        matches.push(lm);
        next.push(lm.id);
        const prevLow = matches.find((x) => x.id === currentParticipants[i]);
        if (prevLow) { prevLow.nextWinnerMatch = lm.id; prevLow.winnerSlot = "A"; }
        const u = matches.find((x) => x.id === upperRound[i]);
        if (u) { u.nextLoserMatch = lm.id; u.loserSlot = "B"; }
      }
      lowerRounds.push(next);
      lrIdx++;

      // Then a sub-round combining lower-bracket winners (no new upper losers)
      if (next.length > 1) {
        const sub = [];
        for (let i = 0; i < next.length; i += 2) {
          const lm = newMatch(null, null, `LB R${lrIdx + 1}`, bo);
          lm.bracket = "lower";
          matches.push(lm);
          sub.push(lm.id);
          const m1 = matches.find((x) => x.id === next[i]);
          const m2 = matches.find((x) => x.id === next[i + 1]);
          if (m1) { m1.nextWinnerMatch = lm.id; m1.winnerSlot = "A"; }
          if (m2) { m2.nextWinnerMatch = lm.id; m2.winnerSlot = "B"; }
        }
        lowerRounds.push(sub);
        currentParticipants = sub;
        lrIdx++;
      } else {
        currentParticipants = next;
      }
    }
  }

  // LB Final — last lower round winner vs upper-final loser
  const upperFinalMatch = matches.find((x) => x.id === rounds[upperRoundsCount - 1][0]);
  if (currentParticipants.length === 1 && upperFinalMatch) {
    const lbFinal = newMatch(null, null, `LB R${lrIdx + 1}`, bo);
    lbFinal.bracket = "lower";
    matches.push(lbFinal);
    const prevLow = matches.find((x) => x.id === currentParticipants[0]);
    if (prevLow) { prevLow.nextWinnerMatch = lbFinal.id; prevLow.winnerSlot = "A"; }
    upperFinalMatch.nextLoserMatch = lbFinal.id;
    upperFinalMatch.loserSlot = "B";
    lowerRounds.push([lbFinal.id]);
    currentParticipants = [lbFinal.id];
    lrIdx++;
  }

  // Grand final: upper winner vs lower winner
  const upperFinal = matches.find((x) => x.id === rounds[rounds.length - 1][0]);
  const lowerFinal = lowerRounds.length ? matches.find((x) => x.id === lowerRounds[lowerRounds.length - 1][0]) : null;
  const grand = newMatch(null, null, "Grand Final", bo);
  grand.bracket = "grand";
  matches.push(grand);
  if (upperFinal) { upperFinal.nextWinnerMatch = grand.id; upperFinal.winnerSlot = "A"; }
  if (lowerFinal) { lowerFinal.nextWinnerMatch = grand.id; lowerFinal.winnerSlot = "B"; }
  rounds.push([grand.id]);

  // Grand Final Reset — only activated if the lower-bracket finalist (slot B) wins the
  // first grand final. Stays "locked" otherwise so the bracket UI can show it as pending.
  const grandReset = newMatch(null, null, "Grand Final Reset", bo);
  grandReset.bracket = "grand";
  grandReset.status = "locked"; // becomes "ready" once feeding match activates it
  matches.push(grandReset);
  grand.resetMatchId = grandReset.id;
  rounds.push([grandReset.id]);
}

function buildRoundRobin(teamIds, bo, matches, rounds) {
  // Round-robin: every team plays every other once.
  const ids = teamIds.slice();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const m = newMatch(ids[i], ids[j], "Group", bo);
      m.status = "ready";
      matches.push(m);
    }
  }
  // Single "round" for visualization purposes
  rounds.push(matches.map((m) => m.id));
  const table = {};
  for (const id of ids) table[id] = { wins: 0, losses: 0, draws: 0, rs: 0, ra: 0 };
  return table;
}

/* ------------------------------------------------------------ */
/* Advance / Finish                                              */
/* ------------------------------------------------------------ */

export function advanceWinner(matches, match, winnerId) {
  // Grand final special case — if the lower-bracket finalist (slot B) wins,
  // activate the reset match. Otherwise, leave the reset locked (no bracket reset).
  if (match.bracket === "grand" && match.resetMatchId) {
    const reset = matches.find((m) => m.id === match.resetMatchId);
    if (reset) {
      const lowerSideWon = winnerId === match.teamB;
      if (lowerSideWon) {
        reset.teamA = match.teamA;
        reset.teamB = match.teamB;
        reset.status = reset.teamA && reset.teamB ? "ready" : "waiting";
      } else {
        reset.status = "locked";
      }
    }
    return;
  }
  if (!match.nextWinnerMatch) return;
  const next = matches.find((m) => m.id === match.nextWinnerMatch);
  if (!next) return;
  if (match.winnerSlot === "A") next.teamA = winnerId;
  else next.teamB = winnerId;
  if (next.teamA && next.teamB) next.status = "ready";
}

export function advanceLoser(matches, match, loserId) {
  if (!match.nextLoserMatch) return;
  const next = matches.find((m) => m.id === match.nextLoserMatch);
  if (!next) return;
  if (match.loserSlot === "A") next.teamA = loserId;
  else next.teamB = loserId;
  if (next.teamA && next.teamB) next.status = "ready";
}

/* ------------------------------------------------------------ */
/* Rendering                                                     */
/* ------------------------------------------------------------ */

export function renderTournament() {
  const wrap = document.getElementById("bracket-wrap");
  if (!wrap) return;
  clear(wrap);
  const s = getState();
  const t = s.tournament;

  if (!t) {
    wrap.appendChild(el("div", { class: "empty-state" }, "Heniz turnir yok. Yokardan format saylap ‘BRACKET DOSE’ bas."));
    return;
  }

  if (t.format === "rr") {
    renderRoundRobin(wrap, s, t);
    return;
  }

  renderEliminationBracket(wrap, s, t);
}

function teamLabel(s, id) {
  if (!id) return { tag: "—", name: "TBD", color: "#5c6b80" };
  const t = s.teams.find((x) => x.id === id);
  if (!t) return { tag: "—", name: "TBD", color: "#5c6b80" };
  return t;
}

function renderEliminationBracket(wrap, s, t) {
  const container = el("div", { class: "bracket" });

  // For double-elim, the last two rounds are Grand Final + Grand Final Reset.
  // Hide the reset column when it's not active (its match status is still "locked").
  const isDouble = t.format === "double";
  const rounds = t.rounds.slice();
  let resetMatch = null;
  if (isDouble && rounds.length >= 2) {
    const lastRound = rounds[rounds.length - 1];
    const candidate = lastRound.length === 1 ? s.matches.find((m) => m.id === lastRound[0]) : null;
    if (candidate && candidate.bracket === "grand") {
      resetMatch = candidate;
      // Always pop the reset out of the regular flow — we render it conditionally below
      rounds.pop();
    }
  }

  // Upper bracket
  rounds.forEach((round, ri) => {
    const col = el("div", { class: "round" });
    const lbl = round.length === 1 && ri === rounds.length - 1 && isDouble ? "Grand Final" :
                round.length === 1 ? "Final" :
                round.length === 2 ? "Semi-final" :
                round.length === 4 ? "Quarter-final" :
                `Round ${ri + 1}`;
    col.appendChild(el("div", { class: "round-label" }, lbl));
    for (const mid of round) {
      const m = s.matches.find((x) => x.id === mid);
      if (!m) continue;
      col.appendChild(renderBracketMatchNode(s, m));
    }
    container.appendChild(col);
  });

  // Grand Final Reset column — show only when active (status "ready"/"live"/"done")
  // or if the parent grand final is finished and the lower side won (reset becomes
  // "ready" via advanceWinner). When still "locked", render a placeholder column.
  if (isDouble && resetMatch) {
    const col = el("div", { class: "round reset-round" });
    col.appendChild(el("div", { class: "round-label" }, "Grand Final Reset"));
    if (resetMatch.status === "locked") {
      col.appendChild(el("div", { class: "bracket-match reset-locked" },
        el("div", { class: "row-team" },
          el("span", { class: "tag" }, "—"),
          el("span", { class: "name" }, "Lower-side win-i bilen ishjenleshyar"),
          el("span", { class: "score" }, ""),
        ),
        el("div", { style: { fontSize: "10px", letterSpacing: ".15em", color: "var(--c-text-mute)", textAlign: "center", marginTop: "4px", fontFamily: "var(--font-display)" } }, `Grand Final Reset · BO${resetMatch.bo}`),
      ));
    } else {
      col.appendChild(renderBracketMatchNode(s, resetMatch));
    }
    container.appendChild(col);
  }

  wrap.appendChild(container);

  // Lower bracket
  if (t.format === "double" && t.lowerRounds && t.lowerRounds.length) {
    wrap.appendChild(el("div", { class: "bracket-section-label" }, "// Lower Bracket"));
    const lower = el("div", { class: "bracket lower-section" });
    t.lowerRounds.forEach((round, ri) => {
      const col = el("div", { class: "round" });
      col.appendChild(el("div", { class: "round-label" }, `LB R${ri + 1}`));
      for (const mid of round) {
        const m = s.matches.find((x) => x.id === mid);
        if (!m) continue;
        col.appendChild(renderBracketMatchNode(s, m));
      }
      lower.appendChild(col);
    });
    wrap.appendChild(lower);
  }

  if (t.champion) {
    const ch = teamLabel(s, t.champion);
    wrap.appendChild(el("div", { style: { marginTop: "30px", textAlign: "center" } },
      el("div", { class: "bracket-section-label", style: { color: "var(--c-orange)" } }, "// CHAMPION"),
      el("div", { class: "team-tag", style: { fontSize: "32px", color: ch.color } }, ch.tag),
      el("div", { class: "team-name", style: { fontSize: "18px" } }, ch.name),
    ));
  }
}

function renderBracketMatchNode(s, m) {
  const A = teamLabel(s, m.teamA);
  const B = teamLabel(s, m.teamB);
  const done = m.status === "done";
  const winnerA = done && m.scoreA > m.scoreB;
  const winnerB = done && m.scoreB > m.scoreA;
  const playable = m.teamA && m.teamB && m.status !== "done";

  const node = el("div", { class: `bracket-match ${playable ? "playable" : ""}` });
  node.addEventListener("click", () => {
    if (m.status === "done") return;
    if (!m.teamA || !m.teamB) { toast("Bu match henuz yzgiderli komanda gosulmadyk", "warning"); return; }
    openMatchEditor(m.id);
  });

  node.appendChild(el("div", { class: `row-team ${winnerA ? "winner" : (done ? "loser" : "")}`, style: { "--team-color": A.color } },
    el("span", { class: "tag" }, A.tag),
    el("span", { class: "name" }, A.name),
    el("span", { class: "score" }, m.scoreA),
  ));
  node.appendChild(el("div", { class: `row-team ${winnerB ? "winner" : (done ? "loser" : "")}`, style: { "--team-color": B.color } },
    el("span", { class: "tag" }, B.tag),
    el("span", { class: "name" }, B.name),
    el("span", { class: "score" }, m.scoreB),
  ));
  if (m.stage) {
    node.appendChild(el("div", { style: { fontSize: "10px", letterSpacing: ".15em", color: "var(--c-text-mute)", textAlign: "center", marginTop: "4px", fontFamily: "var(--font-display)" } }, `${m.stage} · BO${m.bo}`));
  }
  return node;
}

function renderRoundRobin(wrap, s, t) {
  const table = t.rrTable || {};
  const teams = [...s.teams];

  // Calculate live table from matches
  const fresh = {};
  for (const team of teams) fresh[team.id] = { wins: 0, losses: 0, draws: 0, rs: 0, ra: 0, pts: 0 };
  for (const m of s.matches) {
    if (m.status !== "done") continue;
    fresh[m.teamA].rs += m.scoreA; fresh[m.teamA].ra += m.scoreB;
    fresh[m.teamB].rs += m.scoreB; fresh[m.teamB].ra += m.scoreA;
    if (m.scoreA > m.scoreB) { fresh[m.teamA].wins++; fresh[m.teamB].losses++; fresh[m.teamA].pts += 3; }
    else if (m.scoreB > m.scoreA) { fresh[m.teamB].wins++; fresh[m.teamA].losses++; fresh[m.teamB].pts += 3; }
    else { fresh[m.teamA].draws++; fresh[m.teamB].draws++; fresh[m.teamA].pts++; fresh[m.teamB].pts++; }
  }

  const sorted = teams.slice().sort((a, b) => {
    const A = fresh[a.id], B = fresh[b.id];
    if (A.pts !== B.pts) return B.pts - A.pts;
    return (B.rs - B.ra) - (A.rs - A.ra);
  });

  const tableEl = el("table", { class: "rr-table" });
  const thead = el("thead", {}, el("tr", {},
    el("th", {}, "#"),
    el("th", {}, "Komanda"),
    el("th", {}, "Oynalan"),
    el("th", {}, "W"),
    el("th", {}, "L"),
    el("th", {}, "D"),
    el("th", {}, "+/-"),
    el("th", {}, "Pts"),
  ));
  tableEl.appendChild(thead);
  const tbody = el("tbody");
  sorted.forEach((team, i) => {
    const stats = fresh[team.id];
    const played = stats.wins + stats.losses + stats.draws;
    tbody.appendChild(el("tr", {},
      el("td", {}, String(i + 1)),
      el("td", { class: "team", style: { color: team.color } }, `[${team.tag}] ${team.name}`),
      el("td", {}, String(played)),
      el("td", {}, el("span", { class: "rr-pill w" }, String(stats.wins))),
      el("td", {}, el("span", { class: "rr-pill l" }, String(stats.losses))),
      el("td", {}, el("span", { class: "rr-pill d" }, String(stats.draws))),
      el("td", {}, `${stats.rs}:${stats.ra}`),
      el("td", { style: { color: "var(--c-orange)", fontWeight: 900 } }, String(stats.pts)),
    ));
  });
  tableEl.appendChild(tbody);

  wrap.appendChild(el("div", { class: "card-title" }, "Standings"));
  wrap.appendChild(tableEl);

  // Match list
  const ms = el("div", { style: { marginTop: "24px", display: "grid", gap: "10px" } });
  wrap.appendChild(el("div", { class: "card-title", style: { marginTop: "20px" } }, "Matchler"));
  s.matches.forEach((m) => {
    ms.appendChild(renderBracketMatchNode(s, m));
  });
  wrap.appendChild(ms);
}

/* ------------------------------------------------------------ */
/* Champion detection                                            */
/* ------------------------------------------------------------ */

export function checkChampion() {
  const s = getState();
  const t = s.tournament;
  if (!t) return;
  if (t.format === "rr") {
    if (s.matches.every((m) => m.status === "done")) {
      // Champion = team with most points
      const counts = {};
      for (const m of s.matches) {
        if (m.scoreA > m.scoreB) counts[m.teamA] = (counts[m.teamA] || 0) + 3;
        else if (m.scoreB > m.scoreA) counts[m.teamB] = (counts[m.teamB] || 0) + 3;
        else { counts[m.teamA] = (counts[m.teamA] || 0) + 1; counts[m.teamB] = (counts[m.teamB] || 0) + 1; }
      }
      const champion = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (champion) {
        update((st) => { st.tournament.champion = champion; st.tournament.finishedAt = Date.now(); });
        celebrate(champion);
      }
    }
    return;
  }
  // Determine the final-deciding match.
  // For double elim: if the grand final reset is active and done, it decides; otherwise
  // the grand final decides (only if reset is not active i.e. upper-side won).
  if (t.format === "double") {
    const grandRound = t.rounds[t.rounds.length - 2];
    const resetRound = t.rounds[t.rounds.length - 1];
    const grand = grandRound ? s.matches.find((m) => m.id === grandRound[0]) : null;
    const reset = resetRound ? s.matches.find((m) => m.id === resetRound[0]) : null;
    if (reset && reset.status === "done") {
      const champion = reset.scoreA > reset.scoreB ? reset.teamA : reset.teamB;
      update((st) => { st.tournament.champion = champion; st.tournament.finishedAt = Date.now(); });
      celebrate(champion);
      return;
    }
    if (grand && grand.status === "done" && reset && reset.status === "locked") {
      // Upper-side won — no reset needed, grand final is decisive
      const champion = grand.scoreA > grand.scoreB ? grand.teamA : grand.teamB;
      update((st) => { st.tournament.champion = champion; st.tournament.finishedAt = Date.now(); });
      celebrate(champion);
    }
    return;
  }
  const lastRound = t.rounds[t.rounds.length - 1];
  const finalMatch = s.matches.find((m) => m.id === lastRound[0]);
  if (finalMatch && finalMatch.status === "done") {
    const champion = finalMatch.scoreA > finalMatch.scoreB ? finalMatch.teamA : finalMatch.teamB;
    update((st) => { st.tournament.champion = champion; st.tournament.finishedAt = Date.now(); });
    celebrate(champion);
  }
}

function celebrate(teamId) {
  const s = getState();
  const team = s.teams.find((t) => t.id === teamId);
  if (!team) return;
  toast(`CHAMPION: [${team.tag}] ${team.name}`, "success");
  sfx.win();
  confetti({ duration: 3500, count: 220 });
}
