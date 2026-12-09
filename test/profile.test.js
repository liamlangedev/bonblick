import test from "node:test";
import assert from "node:assert/strict";
import {
  PRODUCTS,
  decodeProfile,
  defaultProfile,
  encodeProfile,
  normalizeProfile,
  ratingFor,
  randomProfile,
} from "../site/profile.js";

test("setzt vernünftige Standard-Antworten für alle Pflichtfragen", () => {
  const profile = defaultProfile();
  assert.equal(profile.mode, "profil");
  assert.equal(profile.auto, true);
  assert.equal(profile.recommend, 8);
  assert.deepEqual(profile.products, ["Whopper"]);
  for (const value of Object.values(profile.ratings)) assert.equal(value, 4);
});

test("bereinigt gespeicherte Profile gegen kaputte Werte", () => {
  const profile = normalizeProfile({
    mode: "random",
    auto: false,
    ratings: { order: 9, restaurant: 0, price: "3", speed: 5, staff: -2, standard: 4 },
    recommend: 99,
    products: ["Whopper", "Nicht auf der Karte"],
    comment: `  Guter Service\n${"x".repeat(400)}  `,
    choices: { "Wie zufrieden?": "Zufrieden" },
    orderMethod: 6,
  });
  assert.equal(profile.mode, "random");
  assert.equal(profile.auto, false);
  assert.deepEqual(profile.ratings, {
    standard: 4,
    order: 5,
    restaurant: 1,
    price: 3,
    speed: 5,
    staff: 1,
  });
  assert.equal(profile.recommend, 10);
  assert.deepEqual(profile.products, ["Whopper"]);
  assert.ok(profile.comment.length <= 300);
  assert.equal(profile.orderMethod, "6");
});

test("überlebt den URL-Hash als Base64-Profil", () => {
  const profile = normalizeProfile({
    ...defaultProfile(),
    mode: "random",
    ratings: { standard: 5, order: 4, restaurant: 3, price: 2, speed: 5, staff: 4 },
    products: ["Big King"],
    comment: "Essen war warm und schnell.",
  });
  const encoded = encodeProfile(profile);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeProfile(encoded), profile);
  assert.equal(decodeProfile("nicht base64!"), null);
});

test("erkennt die Fragenart an der Beschriftung", () => {
  const profile = defaultProfile();
  profile.ratings = { standard: 3, order: 2, restaurant: 5, price: 1, speed: 4, staff: 3 };
  assert.equal(ratingFor(profile, "Bitte bewerten Sie die Bestellgenauigkeit"), 2);
  assert.equal(ratingFor(profile, "Sauberkeit des Restaurants"), 5);
  assert.equal(ratingFor(profile, "Preis-Leistungs-Verhältnis"), 1);
  assert.equal(ratingFor(profile, "Servicegeschwindigkeit"), 4);
  assert.equal(ratingFor(profile, "Freundlichkeit des Personals"), 3);
  assert.equal(ratingFor(profile, "Andere Sternebewertungen"), 3);
});

test("erzeugt zufällige Profile innerhalb der erlaubten Werte", () => {
  let seed = 0;
  const rng = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 20; i++) {
    const profile = randomProfile(rng);
    assert.equal(profile.mode, "random");
    for (const value of Object.values(profile.ratings)) assert.ok(value >= 3 && value <= 5);
    assert.ok(profile.recommend >= 7 && profile.recommend <= 10);
    assert.ok(PRODUCTS.includes(profile.products[0]));
    assert.equal(profile.comment, "");
  }
});