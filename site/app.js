import { SURVEY, surveyLink } from "./receipt.js";
import { readVisit, visitComplete } from "./scan.js";
import {
  PRODUCTS,
  defaultProfile,
  encodeProfile,
  normalizeProfile,
  randomProfile,
} from "./profile.js";

const $ = (id) => document.getElementById(id);
const base = new URL("./vendor/", import.meta.url);
const visitKey = "bonblick-setup-visit";
const profileKey = "bonblick-profile-v1";
const ORDER_METHODS = {
  1: "Bestellterminal",
  2: "Theke",
  3: "Mobil am Tisch",
  4: "Abholung",
  5: "Telefon",
  6: "Drive-in",
  7: "Lieferpartner",
  8: "BK-App",
};
let previewUrl,
  pendingVisit,
  busy = false;

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey));
    if (saved) return normalizeProfile(saved);
  } catch {
    /* Use defaults when storage is unavailable or corrupt. */
  }
  return defaultProfile();
}
let profile = loadProfile();

function saveProfile(next) {
  profile = normalizeProfile(next);
  try {
    localStorage.setItem(profileKey, JSON.stringify(profile));
  } catch {
    /* The profile still applies to this visit. */
  }
  renderProfile();
}

function renderProfile() {
  const { mode, ratings, recommend, products, orderMethod, auto, comment } =
    profile;
  const stars = Math.round(
    Object.values(ratings).reduce((sum, value) => sum + value, 0) /
      Object.keys(ratings).length,
  );
  const method = ORDER_METHODS[orderMethod] || "Bestellterminal";
  $("profile-line").textContent = [
    mode === "random" ? "Zufall" : `${stars}/5`,
    method,
    products[0] || "kein Produkt",
    `${recommend}/10`,
    comment ? "mit Kommentar" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  $("profile-mode").textContent =
    mode === "random"
      ? "Zufallsantworten für alle Pflichtfragen"
      : "Dein gespeichertes Profil für alle Pflichtfragen";
  $("auto-mode").checked = auto;
  $("auto-mode-label").textContent = auto
    ? "Automatisch ausfüllen und weiterklicken"
    : "Nur Besuchsdaten eintragen";
}
renderProfile();

function handoffTarget(values) {
  const url = new URL(surveyLink(values));
  const params = new URLSearchParams(url.hash.slice(1));
  params.set("advance", profile.auto ? "1" : "0");
  params.set("return", "1");
  params.set("home", location.origin + location.pathname);
  params.set("p", encodeProfile(profile));
  url.hash = params.toString();
  return url.href;
}

function openWithHelper() {
  const helper = document.documentElement.dataset;
  if (!pendingVisit || helper.bonblickHelfer !== "1") return false;
  const values = {
    ...pendingVisit,
    method: pendingVisit.method || profile.orderMethod,
  };
  pendingVisit = null;
  clearSetupVisit();
  location.assign(handoffTarget(values));
  return true;
}

function clearSetupVisit() {
  try {
    sessionStorage.removeItem(visitKey);
  } catch {
    /* Optional when storage is disabled. */
  }
}

function showVisit(values, isDemo) {
  const details = [
    values.restaurant && `BK-${values.restaurant}`,
    values.date && values.date.split("-").reverse().join("."),
    values.time && `${values.time} Uhr`,
  ];
  $("summary").textContent = details.filter(Boolean).join(" · ");
  $("visit").hidden = !$("summary").textContent;
  const complete = visitComplete(values);
  pendingVisit = isDemo || !complete ? null : values;
  $("setup").hidden = true;
  $("open-survey").hidden = true;
  if (!complete) {
    const missing = [
      ["restaurant", "Filialnummer"],
      ["date", "Datum"],
      ["time", "Uhrzeit"],
    ]
      .filter(([key]) => !values[key])
      .map(([, label]) => label);
    $("status").textContent =
      `Bitte noch ein Foto. Halte ${missing.join(" und ")} scharf im Bild.`;
  } else if (isDemo) {
    $("status").textContent = "Musterbon erkannt.";
  } else if (!openWithHelper()) {
    $("status").textContent = document.documentElement.dataset.bonblickHelfer
      ? "Bon erkannt. Aktualisiere die Formularhilfe, dann startet die Umfrage automatisch."
      : "Bon erkannt. Installiere einmal die Formularhilfe, dann läuft die Umfrage automatisch.";
    $("setup").hidden = false;
    $("open-survey").href = SURVEY;
    $("open-survey").hidden = false;
  }
}

function setBusy(value) {
  busy = value;
  for (const id of ["camera", "gallery", "demo"]) $(id).disabled = value;
  $("progress").hidden = !value;
  document.querySelector(".scanbox").classList.toggle("busy", value);
}

async function scan(file, isDemo = false) {
  if (busy || !file) return;
  pendingVisit = null;
  clearSetupVisit();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  $("visit").hidden = $("result").hidden = $("preview").hidden = true;
  $("paper").hidden = false;
  $("view-label").textContent = "Bonscanner";
  $("progress").value = 0;
  setBusy(true);
  $("status").textContent = "Bon wird gesucht …";
  let worker, values;
  try {
    if (file.size > 35 * 1024 * 1024) throw new RangeError();
    const img = $("preview");
    previewUrl = URL.createObjectURL(file);
    img.src = previewUrl;
    await img.decode();
    img.hidden = false;
    $("paper").hidden = true;
    $("view-label").textContent = isDemo ? "Musterbon" : "Dein Bon";
    const { default: Tesseract } = await import(
      "./vendor/tesseract.esm.min.js"
    );
    worker = await Tesseract.createWorker("deu", 1, {
      workerPath: new URL("worker.min.js", base).href,
      corePath: new URL("tesseract-core-lstm.wasm.js", base).href,
      langPath: base.href,
      logger(event) {
        if (event.status === "recognizing text") {
          $("progress").value = Math.round(event.progress * 100);
          $("status").textContent = "Besuchsdaten werden gelesen …";
        }
      },
    });
    values = await readVisit(img, worker);
  } catch (error) {
    $("status").textContent =
      error instanceof RangeError
        ? "Bitte wähle ein Foto unter 35 MB."
        : "Dieses Foto konnte nicht gelesen werden. Versuche es mit einem scharfen JPEG oder PNG erneut.";
  } finally {
    try {
      if (worker) await worker.terminate();
    } finally {
      setBusy(false);
    }
  }
  if (values) showVisit(values, isDemo);
}

for (const id of ["camera", "gallery"])
  $(id).addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    void scan(file);
  });

$("auto-mode").addEventListener("change", () => {
  saveProfile({ ...profile, auto: $("auto-mode").checked });
  openWithHelper();
});
$("profile-random").addEventListener("click", () =>
  saveProfile(randomProfile()),
);
$("help").addEventListener("click", () => $("guide").showModal());
$("close").addEventListener("click", () => $("guide").close());

// The editor mirrors the stored values, so it always opens with the real profile.
const editorFields = [
  "rating-standard",
  "rating-order",
  "rating-restaurant",
  "rating-price",
  "rating-speed",
  "rating-staff",
];
$("profile-edit").addEventListener("click", () => {
  const ids = {
    "rating-standard": "standard",
    "rating-order": "order",
    "rating-restaurant": "restaurant",
    "rating-price": "price",
    "rating-speed": "speed",
    "rating-staff": "staff",
  };
  for (const id of editorFields) $(id).value = String(profile.ratings[ids[id]]);
  $("editor-recommend").value = String(profile.recommend);
  $("editor-recommend-value").textContent = `${profile.recommend}/10`;
  $("editor-product").replaceChildren(
    ...PRODUCTS.map((product) => {
      const option = document.createElement("option");
      option.value = product;
      option.textContent = product;
      return option;
    }),
  );
  $("editor-product").value = profile.products[0] || PRODUCTS[0];
  $("editor-comment").value = profile.comment;
  $("editor-order").value = profile.orderMethod;
  $("editor").showModal();
});
$("editor-recommend").addEventListener("input", (event) => {
  $("editor-recommend-value").textContent = `${event.target.value}/10`;
});
$("editor-cancel").addEventListener("click", () => $("editor").close());
$("editor").addEventListener("submit", (event) => {
  event.preventDefault();
  const ids = {
    "rating-standard": "standard",
    "rating-order": "order",
    "rating-restaurant": "restaurant",
    "rating-price": "price",
    "rating-speed": "speed",
    "rating-staff": "staff",
  };
  const ratings = {};
  for (const id of editorFields) ratings[ids[id]] = Number($(id).value);
  saveProfile({
    ...profile,
    ratings,
    recommend: Number($("editor-recommend").value),
    products: [$("editor-product").value],
    comment: $("editor-comment").value,
    orderMethod: $("editor-order").value,
  });
  $("editor").close();
});

$("setup").addEventListener("click", () => {
  if (pendingVisit) {
    try {
      sessionStorage.setItem(
        visitKey,
        JSON.stringify({ values: pendingVisit, until: Date.now() + 600000 }),
      );
    } catch {
      /* Scanning remains available. */
    }
  }
  $("install").open = true;
  $("guide").showModal();
});

$("demo").addEventListener("click", async () => {
  if (busy) return;
  $("guide").close();
  $("demo").disabled = true;
  try {
    const response = await fetch(
      new URL("./media/musterbon.png", import.meta.url),
    );
    if (!response.ok) throw new Error();
    await scan(await response.blob(), true);
  } catch {
    $("status").textContent = "Musterbon konnte nicht geladen werden.";
  } finally {
    $("demo").disabled = busy;
  }
});

function showReturnedCode() {
  const code = new URLSearchParams(location.hash.slice(1)).get("code");
  if (!code || !/^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/i.test(code)) return false;
  clearSetupVisit();
  pendingVisit = null;
  history.replaceState(history.state, "", location.pathname + location.search);
  $("code").textContent = code;
  $("copy-code").textContent = "Code kopieren";
  $("result").hidden = false;
  $("result").scrollIntoView();
  if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
  return true;
}

window.addEventListener("hashchange", showReturnedCode);
document.addEventListener("bonblick-ready", openWithHelper);
if (!showReturnedCode()) {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(visitKey));
  } catch {
    /* No resumable scan. */
  }
  if (saved?.until > Date.now() && saved.values && visitComplete(saved.values))
    showVisit(saved.values, false);
  else clearSetupVisit();
}

$("copy-code").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("code").textContent);
    $("copy-code").textContent = "Kopiert";
  } catch {
    $("copy-code").textContent = "Markiere und kopiere den Code oben";
  }
});
