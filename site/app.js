import { parseReceipt, surveyLink } from "./receipt.js";

const $ = (id) => document.getElementById(id);
const fields = ["restaurant", "date", "time", "method"];
const base = new URL("./vendor/", import.meta.url);
let previewUrl;
let busy = false;
let demo = false;

function updateHelper() {
  const ready = document.documentElement.dataset.bonblickHelfer === "1";
  $("helper-state").textContent = ready
    ? "Formularhilfe aktiv"
    : "Formularhilfe einrichten";
  $("helper-text").textContent = ready
    ? "Dein Browser übernimmt die geprüften Werte beim Öffnen der Umfrage."
    : "Für die automatische Übernahme richte einmal den Browser-Helfer ein. Ohne Helfer kannst du die Werte hier ablesen.";
}
updateHelper();
document.addEventListener("bonblick-ready", updateHelper);
for (const id of ["help", "setup"])
  $(id).addEventListener("click", () => $("guide").showModal());
$("close").addEventListener("click", () => $("guide").close());

function setBusy(value) {
  busy = value;
  for (const id of ["camera", "gallery", "demo", "manual"])
    $(id).disabled = value;
  $("progress").hidden = !value;
  document.querySelector(".scanbox").classList.toggle("busy", value);
}
function showReview(values) {
  for (const field of fields) $(field).value = values[field] || "";
  $("review").hidden = false;
  $("launch").disabled = demo;
  $("handoff").textContent = demo
    ? "Musterbon zum Ausprobieren. Fotografiere für die echte Umfrage deinen eigenen Bon."
    : "";
  $("review-title").focus();
}
function clearPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  $("preview").removeAttribute("src");
  $("preview").hidden = true;
  $("paper").hidden = false;
  $("view-label").textContent = "Musteransicht";
}
async function scan(file, isDemo = false) {
  if (busy || !file) return;
  clearPreview();
  demo = isDemo;
  $("result").hidden = true;
  $("review").hidden = true;
  $("progress").value = 0;
  setBusy(true);
  $("status").textContent = "Bild wird vorbereitet …";
  let worker;
  let values = {};
  try {
    if (file.size > 35 * 1024 * 1024)
      throw new Error(
        "Das Bild ist zu groß. Bitte verkleinere es oder wähle ein Foto unter 35 MB.",
      );
    previewUrl = URL.createObjectURL(file);
    const img = $("preview");
    img.src = previewUrl;
    try {
      await img.decode();
    } catch {
      throw new Error(
        "Dieses Bild lässt sich nicht öffnen. Bitte wähle ein JPEG, PNG oder WebP.",
      );
    }
    img.hidden = false;
    $("paper").hidden = true;
    $("view-label").textContent = isDemo ? "Musterbon" : "Dein Bon";
    const scale = Math.min(
      1,
      2800 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    $("status").textContent = "Deutsche Texterkennung wird geladen …";
    const { default: Tesseract } = await import(
      "./vendor/tesseract.esm.min.js"
    );
    worker = await Tesseract.createWorker("deu", 1, {
      workerPath: new URL("worker.min.js", base).href,
      corePath: new URL("tesseract-core-lstm.wasm.js", base).href,
      langPath: base.href,
      logger(event) {
        if (event.status !== "recognizing text") return;
        $("progress").value = Math.round(event.progress * 100);
        $("status").textContent = `Bon wird gelesen … ${$("progress").value} %`;
      },
    });
    const { data } = await worker.recognize(canvas);
    values = parseReceipt(data.text);
    $("status").textContent = Object.values(values).some(Boolean)
      ? "Bon gelesen. Prüfe die Besuchsdaten."
      : "Keine eindeutigen Besuchsdaten erkannt. Ergänze sie unten oder fotografiere den Bon erneut.";
  } catch (error) {
    $("status").textContent = [
      "Das Bild ist zu groß.",
      "Dieses Bild lässt sich nicht öffnen.",
    ].some((prefix) => error.message?.startsWith(prefix))
      ? error.message
      : "Die Texterkennung konnte nicht abgeschlossen werden. Versuche es erneut oder gib die Daten von Hand ein.";
  } finally {
    try {
      if (worker) await worker.terminate();
    } finally {
      setBusy(false);
      showReview(values);
    }
  }
}
for (const id of ["camera", "gallery"])
  $(id).addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    void scan(file);
  });
$("demo").addEventListener("click", async () => {
  if (busy) return;
  $("demo").disabled = true;
  try {
    const response = await fetch(
      new URL("./media/musterbon.png", import.meta.url),
    );
    if (!response.ok) throw new Error();
    await scan(await response.blob(), true);
  } catch {
    $("status").textContent = "Der Musterbon konnte nicht geladen werden.";
  } finally {
    $("demo").disabled = busy;
  }
});
$("manual").addEventListener("click", () => {
  demo = false;
  clearPreview();
  $("result").hidden = true;
  $("status").textContent = "";
  showReview({});
});
const today = new Date();
$("date").max =
  `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (demo || !$("form").reportValidity()) return;
  const values = Object.fromEntries(fields.map((key) => [key, $(key).value]));
  const ready = document.documentElement.dataset.bonblickHelfer === "1";
  const url = new URL(surveyLink(values));
  if (!ready) url.hash = "";
  window.open(url.href, "_blank", "noopener,noreferrer");
  $("handoff").textContent = ready
    ? "Prüfe deine Angaben im Umfrage-Tab. Den Code zeigt BK nach Abschluss an."
    : "Übertrage die oben angezeigten Werte in den Umfrage-Tab. Den Code zeigt BK nach Abschluss an.";
});
function showReturnedCode() {
  const result = new URLSearchParams(location.hash.slice(1)).get("code");
  if (!result || !/^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/i.test(result)) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  $("result").hidden = false;
  $("code").textContent = result;
  $("copy-code").textContent = "Code kopieren";
  $("result").scrollIntoView();
}
window.addEventListener("hashchange", showReturnedCode);
showReturnedCode();
$("copy-code").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("code").textContent);
    $("copy-code").textContent = "Kopiert";
  } catch {
    $("copy-code").textContent = "Markiere und kopiere den Code oben";
  }
});
