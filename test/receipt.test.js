import test from "node:test";
import assert from "node:assert/strict";
import { parseReceipt, surveyLink } from "../site/receipt.js";

const example =
  "Restaurant-Nr. 04217\nDatum 08.12.2025 12:48:05\nBestellterminal";
test("liest deutsche Bonfelder und erhält führende Nullen", () => {
  assert.deepEqual(parseReceipt(example), {
    restaurant: "04217",
    date: "2025-12-08",
    time: "12:48",
    method: "1",
  });
});
test("lässt mehrdeutige und ungültige Angaben offen", () => {
  assert.deepEqual(
    parseReceipt(
      "Bon-Nr. 12345\n31.02.2025\n12:05\n13:05\nBestellterminal oder Drive-in",
    ),
    { restaurant: "", date: "", time: "", method: "" },
  );
});
test("ignoriert die Signaturzeit und unterstützt alternative Datumsformate", () => {
  assert.equal(parseReceipt(example + "\nTSE Signatur 13:01:55").time, "12:48");
  assert.equal(parseReceipt("8/12/25").date, "2025-12-08");
  assert.equal(parseReceipt("2024-02-29").date, "2024-02-29");
});
test("liest BK-Filialnummer, Datum ohne Punkte und 12-/24-Stunden-Uhr", () => {
  assert.deepEqual(
    parseReceipt(
      "n. BK-12345\nDatum 05 12.2026\n04:56:25 PM\nBestellart Im Haus",
    ),
    {
      restaurant: "12345",
      date: "2026-12-05",
      time: "16:56",
      method: "",
    },
  );
  assert.equal(parseReceipt("Uhrzeit 165601 Uhr").time, "16:56");
  assert.equal(parseReceipt("04 5 25 PM").time, "");
  assert.equal(parseReceipt("2026-12-05 12:18 Uhr").time, "12:18");
});
test("übergibt die vier geprüften Werte im URL-Fragment", () => {
  const values = parseReceipt(example);
  const url = new URL(surveyLink(values));
  assert.equal(url.origin, "https://survey3.medallia.eu");
  assert.equal(url.searchParams.has("restaurant"), false);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.hash.slice(1))), {
    bonblick: "1",
    ...values,
  });
});
