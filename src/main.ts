import { registerSW } from "virtual:pwa-register";
import explanations from "./content/explanations.yaml";
import terms from "./content/terms.yaml";
import catalogueData from "./data/catalogue.json";
import { buildAnnotations } from "./engine/annotations";
import { loadDisplaySettings, saveDisplaySettings } from "./engine/displaySettings";
import { loadProgress, saveProgress } from "./engine/storage";
import { Study } from "./engine/study";
import type { Catalogue } from "./engine/types";
import { h } from "./ui/dom";
import {
  type Context,
  type Screen,
  browseScreen,
  examResultScreen,
  examScreen,
  governmentNoteScreen,
  notFound,
  notesScreen,
  practiceScreen,
  settingsScreen,
  singleQuestionScreen,
  startScreen,
  statesNoteScreen,
  statsScreen,
} from "./ui/screens";
import "./style.css";

const catalogue = catalogueData as Catalogue;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const annotations = buildAnnotations(catalogue, terms, explanations);
const storage = browserStorage();
const study = new Study(catalogue, loadProgress(storage, catalogue), { random: Math.random, now: Date.now });
study.subscribe(() => saveProgress(storage, study.progress));
saveProgress(storage, study.progress); // persists a mock exam that timed out while the site was closed

const navigate = (hash: string) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};
const display = loadDisplaySettings(storage);
const ctx: Context = { study, annotations, display, saveDisplay: () => saveDisplaySettings(storage, display), navigate };

function route(hash: string): Screen {
  const [path] = hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case undefined:
      return startScreen(ctx);
    case "ueben":
      return practiceScreen(ctx);
    case "markiert":
      return practiceScreen(ctx, { starredOnly: true });
    case "fragen":
      return browseScreen(ctx);
    case "frage":
      return parts[1] ? singleQuestionScreen(ctx, parts[1]) : notFound();
    case "pruefung":
      if (parts[1] === "ergebnis") return examResultScreen(ctx, Number(parts[2]));
      return examScreen(ctx, Number(parts[1] ?? 1));
    case "notizen":
      if (parts[1] === "regierung") return governmentNoteScreen();
      if (parts[1] === "bundeslaender") return statesNoteScreen();
      return parts[1] ? notFound() : notesScreen();
    case "statistik":
      return statsScreen(ctx);
    case "einstellungen":
      return settingsScreen(ctx);
    default:
      return notFound();
  }
}

const app = document.getElementById("app")!;
let current: Screen | null = null;

function render() {
  current?.dispose?.();
  current = route(location.hash);
  document.title = current.title === "Leben in Deutschland" ? "Leben in Deutschland – Übung" : `${current.title} · LiD Übung`;
  const isHome = location.hash === "" || location.hash === "#/";
  app.replaceChildren(
    h(
      "header",
      { class: "topbar" },
      isHome ? h("span") : h("a", { href: "#/", class: "back", "aria-label": "Zur Startseite" }, "←"),
      h("h1", {}, current.title),
      h("span"),
    ),
    h("main", {}, current.content),
  );
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();

// Offline support: a new version downloads in the background; the user chooses when to reload.
const updateSW = registerSW({
  onNeedRefresh() {
    document.body.append(
      h(
        "div",
        { class: "update-banner", role: "status" },
        h("span", {}, "Neue Version verfügbar"),
        h(
          "button",
          {
            type: "button",
            class: "button primary",
            onclick: async () => {
              await updateSW(true); // activates the new version, then reloads once it controls the page
              // on the very first visit no service worker controls the page yet, so reload directly
              if (!navigator.serviceWorker.controller) location.reload();
            },
          },
          "Neu laden",
        ),
      ),
    );
  },
});
