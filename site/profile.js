export const PRODUCTS = [
  "Whopper",
  "Big King",
  "Crispy Chicken",
  "Long Chicken",
  "King's Steakhouse",
  "Bacon King",
  "Plant-based Whopper",
  "Hamburger / Cheeseburger",
];

// Question keywords are matched against the survey caption. The fallback
// rating is used for star grids without a recognised caption.
export const RATING_KEYS = [
  ["order", /bestellgenauigkeit|genauigkeit/i],
  ["restaurant", /sauberkeit|restaurant|hygiene/i],
  ["price", /preis|leistung/i],
  ["speed", /servicegeschwindigkeit|geschwindigkeit|wartezeit|schnell/i],
  ["staff", /freundlichkeit|personal|mitarbeiter/i],
];

export function defaultProfile() {
  return {
    mode: "profil",
    auto: true,
    ratings: {
      standard: 4,
      order: 4,
      restaurant: 4,
      price: 4,
      speed: 4,
      staff: 4,
    },
    recommend: 8,
    products: ["Whopper"],
    comment: "",
    choices: {},
    orderMethod: "1",
  };
}

const clamp = (value, low, high, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number) || String(value).trim() === "") return fallback;
  return Math.min(high, Math.max(low, Math.round(number)));
};
const cleanText = (value, max) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .trim()
    .slice(0, max);

export function normalizeProfile(input) {
  const base = defaultProfile();
  if (!input || typeof input !== "object") return base;
  const ratings = {};
  for (const key of Object.keys(base.ratings))
    ratings[key] = clamp(input.ratings?.[key], 1, 5, base.ratings[key]);
  const products = Array.isArray(input.products)
    ? input.products.filter((product) => PRODUCTS.includes(product)).slice(0, 4)
    : base.products;
  const choices = {};
  if (input.choices && typeof input.choices === "object") {
    for (const [key, value] of Object.entries(input.choices).slice(0, 20)) {
      const label = cleanText(value, 120);
      if (label) choices[cleanText(key, 60)] = label;
    }
  }
  return {
    mode: input.mode === "random" ? "random" : "profil",
    auto: input.auto !== false,
    ratings,
    recommend: clamp(input.recommend, 0, 10, base.recommend),
    products: products.length ? products : base.products,
    comment: cleanText(input.comment, 300),
    choices,
    orderMethod: /^[1-8]$/.test(String(input.orderMethod))
      ? String(input.orderMethod)
      : base.orderMethod,
  };
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// URL-safe Base64 without padding, so the profile survives a URL fragment.
export function encodeProfile(profile) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(normalizeProfile(profile)),
  );
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const chunk = (a << 16) | (b << 8) | c;
    out += B64[(chunk >> 18) & 63] + B64[(chunk >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(chunk >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[chunk & 63];
  }
  return out;
}

export function decodeProfile(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{4,4096}$/.test(value))
    return null;
  const bytes = [];
  for (let i = 0; i < value.length; i += 4) {
    const digits = value
      .slice(i, i + 4)
      .split("")
      .map((char) => B64.indexOf(char));
    const chunk =
      (digits[0] << 18) |
      (digits[1] << 12) |
      ((digits[2] ?? 0) << 6) |
      (digits[3] ?? 0);
    bytes.push((chunk >> 16) & 255);
    if (digits.length > 2) bytes.push((chunk >> 8) & 255);
    if (digits.length > 3) bytes.push(chunk & 255);
  }
  try {
    return normalizeProfile(
      JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))),
    );
  } catch {
    return null;
  }
}

export function ratingFor(profile, caption) {
  const key = RATING_KEYS.find(([, pattern]) => pattern.test(caption))?.[0];
  return clamp(profile?.ratings?.[key ?? "standard"], 1, 5, 4);
}

export function randomProfile(random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const stars = () => 3 + Math.floor(random() * 3);
  return normalizeProfile({
    ...defaultProfile(),
    mode: "random",
    ratings: {
      standard: stars(),
      order: stars(),
      restaurant: stars(),
      price: stars(),
      speed: stars(),
      staff: stars(),
    },
    recommend: 7 + Math.floor(random() * 4),
    products: [pick(PRODUCTS)],
    comment: "",
  });
}
