/**
 * App entry — wiring up tabs, top-bar actions, and re-renders.
 */

import { getState, subscribe, reset, exportJSON, importJSON } from "./storage.js";
import { startBackgroundGrid, startClock, toast, openModal, closeModal, el } from "./ui.js";
import { sfx, toggleSound, isSoundOn } from "./sounds.js";
import { renderPlayers, openPlayerModal, seedDemo, setPlayerSearchQuery, getPlayerSearchQuery } from "./players.js";
import { renderTeams, doDraft, startCaptainDraft, clearTeams } from "./teams.js";
import { renderTournament, generateBracket, resetBracket } from "./tournament.js";
import { renderMatches } from "./match.js";
import { renderDashboard, renderStatsPanel } from "./stats.js";

let activeTab = "dashboard";

function showTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== tab));
  refresh();
}

function refresh() {
  renderDashboard();
  if (activeTab === "players") renderPlayers();
  if (activeTab === "draft") renderTeams();
  if (activeTab === "tournament") renderTournament();
  if (activeTab === "matches") renderMatches();
  if (activeTab === "stats") renderStatsPanel();
}

function wireTabs() {
  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => {
      sfx.click();
      showTab(t.dataset.tab);
    });
    t.addEventListener("mouseenter", () => sfx.hover());
  });
}

function wireTopbar() {
  document.getElementById("btn-sound")?.addEventListener("click", () => {
    toggleSound();
    syncSoundBtn();
    sfx.click();
    toast(`Ses ${isSoundOn() ? "achyk" : "yapyk"}`, "info");
  });
  syncSoundBtn();

  document.getElementById("btn-export")?.addEventListener("click", () => {
    sfx.click();
    const blob = new Blob([exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cs2-tournament-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast("Export edildi (.json)", "success");
  });

  const fileInput = document.getElementById("file-import");
  document.getElementById("btn-import")?.addEventListener("click", () => {
    sfx.click();
    fileInput?.click();
  });
  fileInput?.addEventListener("change", () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importJSON(reader.result);
        toast("Import edildi", "success");
        sfx.success();
      } catch (e) {
        toast(`Import yalnyshlyk: ${e.message}`, "error");
        sfx.error();
      }
      fileInput.value = "";
    };
    reader.readAsText(f);
  });

  document.getElementById("btn-reset")?.addEventListener("click", () => {
    sfx.click();
    openConfirm({
      title: "Ahli maglumaty pozjak?",
      message: "Bu hereket gaytarylmayar. Oyunchylar, komandalar, matchler — hemmesi pozular.",
      confirmText: "HOWWA POZ",
      danger: true,
      onConfirm: () => {
        reset();
        toast("Ahli maglumat poz tamamlandy", "warning");
        sfx.warn();
      },
    });
  });
}

function syncSoundBtn() {
  const btn = document.getElementById("btn-sound");
  if (!btn) return;
  btn.style.color = isSoundOn() ? "var(--c-cyan)" : "var(--c-text-mute)";
  btn.title = isSoundOn() ? "Sesi yap" : "Sesi ach";
}

function openConfirm({ title, message, confirmText = "OK", danger = false, onConfirm }) {
  const body = el("div", {}, el("p", { style: { lineHeight: 1.55 } }, message));
  const footer = [
    el("button", { class: "btn ghost", onClick: () => closeModal() }, "Yatyr"),
    el("button", {
      class: `btn ${danger ? "danger" : "primary"}`,
      onClick: () => { onConfirm?.(); closeModal(); },
    }, confirmText),
  ];
  openModal({ title, body, footer });
}

function wirePlayers() {
  document.getElementById("btn-add-player")?.addEventListener("click", () => {
    sfx.click();
    openPlayerModal(null);
  });
  document.getElementById("btn-seed-players")?.addEventListener("click", () => {
    sfx.click();
    seedDemo();
  });

  const searchInput = document.getElementById("player-search");
  const clearBtn = document.getElementById("player-search-clear");
  const syncClear = () => {
    if (!clearBtn) return;
    clearBtn.classList.toggle("visible", !!(searchInput?.value || ""));
  };
  searchInput?.addEventListener("input", () => {
    setPlayerSearchQuery(searchInput.value);
    syncClear();
  });
  clearBtn?.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.value = "";
    setPlayerSearchQuery("");
    syncClear();
    searchInput.focus();
    sfx.click();
  });
  // Initialise input value from stored query (in case panel is re-entered)
  if (searchInput) {
    searchInput.value = getPlayerSearchQuery();
    syncClear();
  }
}

function wireDraft() {
  const countInput = document.getElementById("draft-count");
  countInput?.addEventListener("input", () => {
    const n = parseInt(countInput.value, 10);
    if (Number.isNaN(n)) return;
    if (n < 2) countInput.value = "2";
    if (n > 32) countInput.value = "32";
  });

  document.getElementById("btn-do-draft")?.addEventListener("click", () => {
    sfx.click();
    const size = parseInt(document.getElementById("draft-size").value, 10);
    let count = parseInt(document.getElementById("draft-count").value, 10);
    if (Number.isNaN(count) || count < 2) count = 2;
    if (count > 32) count = 32;
    document.getElementById("draft-count").value = String(count);
    const mode = document.getElementById("draft-mode").value;
    // Save chosen team size
    import("./storage.js").then(({ update }) => {
      update((s) => { s.settings.teamSize = size; });
    });
    if (mode === "captain") {
      startCaptainDraft({ teamSize: size, teamCount: count });
    } else {
      doDraft({ mode, teamCount: count, teamSize: size });
    }
  });
  document.getElementById("btn-clear-teams")?.addEventListener("click", () => {
    sfx.click();
    openConfirm({
      title: "Komandalary poz?",
      message: "Komandalar we sheylelik bilen turnir we matchler hem pozular.",
      confirmText: "POZ",
      danger: true,
      onConfirm: () => clearTeams(),
    });
  });
}

function wireTournament() {
  document.getElementById("btn-gen-bracket")?.addEventListener("click", () => {
    sfx.click();
    const format = document.getElementById("t-format").value;
    const bo = parseInt(document.getElementById("t-bo").value, 10);
    if (getState().tournament) {
      openConfirm({
        title: "Eyyam turnir bar",
        message: "Taze bracket dosemek bilen mevcut turnir we matchler pozular.",
        confirmText: "DOWAM ET",
        danger: true,
        onConfirm: () => generateBracket({ format, bo }),
      });
    } else {
      generateBracket({ format, bo });
    }
  });
  document.getElementById("btn-reset-bracket")?.addEventListener("click", () => {
    sfx.click();
    openConfirm({
      title: "Bracketi reset etjekmi?",
      message: "Matchler we turnir maglumatlary pozular. Oyunchylar we komandalar galar.",
      confirmText: "RESET",
      danger: true,
      onConfirm: () => resetBracket(),
    });
  });
}

/* Welcome / first run */
function welcomeIfFirstRun() {
  const s = getState();
  if (s.players.length === 0 && !localStorage.getItem("cs2td:welcomed")) {
    localStorage.setItem("cs2td:welcomed", "1");
    const body = el("div", {},
      el("p", { style: { lineHeight: 1.6 } }, "Bu paneli oz CS2 turnirini gurnamak ushin doreldik. Ahli maglumatlar dine senin brauzeryndaky localStorage-da saklanar — server yok."),
      el("ol", { style: { paddingLeft: "20px", lineHeight: 1.7, color: "var(--c-text-dim)" } },
        el("li", {}, "Oyunchylar bolumune girip oyunchy gosh (ya-da 'Demo doldur')."),
        el("li", {}, "Komanda Draft bolumune girip rezhim saylap, draft basla."),
        el("li", {}, "Turnir bolumune girip bracketi dose."),
        el("li", {}, "Matchleri dolandyr, MVP saylap netijeleri yaz."),
      ),
    );
    const footer = [
      el("button", { class: "btn primary", onClick: () => closeModal() }, "BASHLAYAS"),
    ];
    openModal({ title: "CS2 Tournament Dashboard", body, footer });
  }
}

/* Init */
function init() {
  startBackgroundGrid();
  startClock();
  wireTabs();
  wireTopbar();
  wirePlayers();
  wireDraft();
  wireTournament();

  subscribe(() => refresh());
  showTab("dashboard");
  welcomeIfFirstRun();

  // Try to register a service worker for PWA offline support
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
