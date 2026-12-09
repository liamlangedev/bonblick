export const SURVEY =
  "https://survey3.medallia.eu/?rbi-bk-non&brand=2&dev=6&av=aa&lang=de";

export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function parseReceipt(text) {
  const lines = text.replace(/[\u00a0\t]/g, " ").split(/\r?\n/);
  const restaurantLabel =
    /\b(?:restaurant|store|filiale?|filial|standort|rest\.?)\s*(?:[-–.:# ]*(?:nummer|number|nr\.?|no\.?|id|#))?\s*[:#.\-]?\s*(\d{2,8})(?!\d)/i;
  const restaurants = new Set();
  const dates = new Set();
  const times = new Set();
  for (const line of lines) {
    const restaurant =
      line.match(restaurantLabel)?.[1] ??
      line.match(/\b(?:BK|Burger King)\s*#\s*(\d{2,8})\b/i)?.[1];
    if (restaurant) restaurants.add(restaurant);
    // Fiscal signatures and card authorizations often carry a second timestamp.
    if (
      /TSE|Signatur|Zertifikat|Seriennummer|Transaktionsende|Transaktionsbeginn/i.test(
        line,
      )
    )
      continue;
    for (const match of line.matchAll(
      /\b(\d{1,2})([.\/-])(\d{1,2})\2(20\d{2}|\d{2})\b/g,
    )) {
      const [, day, , month, year] = match;
      const iso = `${year.length === 2 ? "20" + year : year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      if (validDate(iso)) dates.add(iso);
    }
    for (const [iso] of line.matchAll(/\b20\d{2}-\d{2}-\d{2}\b/g))
      if (validDate(iso)) dates.add(iso);
    for (const [, hour, minute] of line.matchAll(
      /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/g,
    ))
      times.add(`${hour.padStart(2, "0")}:${minute}`);
  }
  const methods = [
    ["1", /\b(?:kiosk|bestellterminal|self.?order)\b/i],
    ["2", /\b(?:theke|front counter)\b/i],
    ["3", /mobile bestellung am tisch/i],
    ["4", /mobile bestellung zur abholung/i],
    ["5", /telefonische bestellung/i],
    ["6", /\bdrive[\s-]?(?:in|thru|through)\b/i],
    ["7", /\b(?:lieferando|uber eats|deliveroo|wolt)\b/i],
    ["8", /burger king[\s-]liefer[\s-]app/i],
  ].filter(([, pattern]) => pattern.test(text));
  const only = (set) => (set.size === 1 ? [...set][0] : "");
  return {
    restaurant: only(restaurants),
    date: only(dates),
    time: only(times),
    method: methods.length === 1 ? methods[0][0] : "",
  };
}

export function surveyLink(fields) {
  const url = new URL(SURVEY);
  url.hash = new URLSearchParams({ bonblick: "1", ...fields }).toString();
  return url.href;
}
