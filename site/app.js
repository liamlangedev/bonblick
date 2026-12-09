import { SURVEY, surveyLink } from "./receipt.js";
import { readVisit, visitComplete } from "./scan.js";

const $ = (id) => document.getElementById(id);
const base = new URL("./vendor/", import.meta.url);
const visitKey = "bonblick-setup-visit";
function savedCheckbox(id) {
  const checkbox = $(id);
  const key = `bonblick-${id}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) checkbox.checked = saved === "1";
  } catch {
    /* The setting still works in this tab. */
  }
  checkbox.addEventListener("change", () => {
    try {
      localStorage.setItem(key, checkbox.checked ? "1" : "0");
    } catch {
      /* Storage is optional. */
    }
  });
  return checkbox;
}
const terminalDefault = savedCheckbox("terminal-default");
const autoAdvance = savedCheckbox("auto-advance");
let previewUrl,
  pendingVisit,
  busy = false;

function openWithHelper() {
  const helper = document.documentElement.dataset;
  if (!pendingVisit || helper.bonblickHelfer !== "1") return false;
  const method = pendingVisit.method || (terminalDefault.checked ? "1" : "");
  if (autoAdvance.checked && method && helper.bonblickAdvance !== "1")
    return false;
  const target = surveyLink({
    ...pendingVisit,
    method,
    ...(autoAdvance.checked ? { advance: "1" } : {}),
  });
  pendingVisit = null;
  clearSetupVisit();
  location.assign(target);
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
    const outdated = document.documentElement.dataset.bonblickHelfer === "1";
    $("status").textContent = outdated
      ? "Bon erkannt. Aktualisiere die Formularhilfe, damit Weiter automatisch funktioniert."
      : "Bon erkannt. Aktiviere die Formularhilfe, damit die Daten automatisch bei BK ankommen.";
    $("setup").textContent = outdated
      ? "Formularhilfe aktualisieren"
      : "Automatisches Ausfüllen einrichten";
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
autoAdvance.addEventListener("change", openWithHelper);
terminalDefault.addEventListener("change", openWithHelper);
$("help").addEventListener("click", () => $("guide").showModal());
$("close").addEventListener("click", () => $("guide").close());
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
