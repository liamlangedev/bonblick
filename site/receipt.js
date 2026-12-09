export const SURVEY =
  "https://survey3.medallia.eu/?rbi-bk-non&brand=2&dev=6&av=aa&lang=de";

export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function readDate(line, dates) {
  // Mask dates before reading the time, so date digits cannot become hours.
  const isoPattern = /\b20\d{2}-\d{2}-\d{2}\b/g;
  line = line.replace(isoPattern, (iso) => {
    if (validDate(iso)) dates.add(iso);
    return " ";
  });
  // OCR can drop the faint dots on thermal paper. Accept whitespace only
  // when the year has four digits, to avoid treating times as dates.
  return line.replace(
    /\b(\d{1,2})[.\s/-]+(\d{1,2})[.\s/-]+(20\d{2})\b|\b(\d{1,2})([./-])(\d{1,2})\5(\d{2})\b/g,
    (_match, d1, m1, y1, d2, _separator, m2, y2) => {
      const day = d1 || d2,
        month = m1 || m2,
        year = y1 || "20" + y2;
      const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      if (validDate(iso)) dates.add(iso);
      return " ";
    },
  );
}

function readTime(line, times) {
  function add(hh, mm, meridiem) {
    let hour = Number(hh);
    if (hour > 23 || (meridiem && (hour < 1 || hour > 12))) return;
    if (meridiem)
      hour = (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);
    times.add(`${String(hour).padStart(2, "0")}:${mm}`);
  }
  // A time marker allows missing separators, e.g. “1656 01 Uhr”.
  const marked =
    /(?:^|[^\d:.])(\d{1,2})[:.\s]?([0-5]\d)(?:[:.\s]?([0-5]\d))?\s*(AM|PM|Uhr)\b/gi;
  const rest = line.replace(
    marked,
    (match, hour, minute, seconds, marker, offset) => {
      // A damaged clock such as “04 5 25 PM” must not become “5:25 PM”.
      if (/(?:^|[^\d./:\-])\d{1,2}[.:\s]*$/.test(line.slice(0, offset)))
        return " ";
      add(hour, minute, marker.toLowerCase() === "uhr" ? "" : marker);
      return " ";
    },
  );
  for (const [, hour, minute] of rest.matchAll(
    /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/g,
  ))
    add(hour, minute);
}

export function parseReceipt(text) {
  const restaurants = new Set(),
    dates = new Set(),
    times = new Set();
  const restaurantLabel =
    /\b(?:restaurant|store|filiale?|filial|standort|rest\.?)\s*(?:[-–.:# ]*(?:nummer|number|nr\.?|no\.?|id|#))?\s*[:#.\-]?\s*(\d{2,8})(?!\d)/i;
  for (const line of text.replace(/[\u00a0\t]/g, " ").split(/\r?\n/)) {
    const restaurant =
      line.match(restaurantLabel)?.[1] ??
      line.match(/\b(?:BK|Burger King)\s*[-–—#]\s*(\d{2,8})\b/i)?.[1];
    if (restaurant) restaurants.add(restaurant);
    if (
      /TSE|Signatur|Zertifikat|Seriennummer|Transaktionsende|Transaktionsbeginn|\d{4}-\d{2}-\d{2}T\d{2}/i.test(
        line,
      )
    )
      continue;
    readTime(readDate(line, dates), times);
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
