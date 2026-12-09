import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { SURVEY } from "../site/receipt.js";
import { defaultProfile, encodeProfile } from "../site/profile.js";

const script = readFileSync(
  new URL("../site/bonblick.user.js", import.meta.url),
  "utf8",
);
const receiptForm = `<main><form><fieldset><legend>Erforderlich</legend><input name="spl_q_rbi_restaurant_num_txt"></fieldset><fieldset><legend>Erforderlich</legend><input name="cal_q_rbi_visit_date" placeholder="DD-MM-YYYY"></fieldset><fieldset><legend>Erforderlich</legend><select name="dd_q_rbi_visit_time_enum"><option value=""></option><option value="13">12:00 – 12:59</option></select></fieldset><fieldset><legend>Erforderlich</legend><input type="radio" name="onf_q_rbi_order_method_enum" value="6"></fieldset><button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form></main>`;
const questionForm = `<main><form><fieldset><legend>Erforderlich Bitte bewerten Sie die Bestellgenauigkeit</legend>${[1, 2, 3, 4, 5].map((n) => `<input type="radio" name="q_rbi_rating" value="${n}">`).join("")}</fieldset><fieldset><legend>Erforderlich Wie zufrieden?</legend><input type="radio" name="q_rbi_choice" value="a"><input type="radio" name="q_rbi_choice" value="b"></fieldset><fieldset><legend>Erforderlich Was hat Ihnen am besten gefallen?</legend><textarea name="q_rbi_comment" required></textarea></fieldset><button id="buttonNext" type="submit">Weiter</button></form></main>`;

function geometry(w) {
  // jsdom has no layout engine; the helper only acts on visible controls.
  w.Element.prototype.getBoundingClientRect = () => ({
    width: 100,
    height: 20,
    top: 0,
    left: 0,
    right: 100,
    bottom: 20,
  });
}

function survey(run, extra = "") {
  const profile = encodeProfile(defaultProfile());
  const dom = new JSDOM(run === "receipt" ? receiptForm : questionForm, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=1&return=0&p=${profile}${extra}`,
    runScripts: "outside-only",
  });
  geometry(dom.window);
  return dom;
}
const clickNext = (w) => {
  const form = w.document.querySelector("form");
  let clicks = 0;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    ++clicks;
  });
  return () => clicks;
};

test("trägt die Besuchsdaten in die erste Seite ein und klickt Weiter", async () => {
  const dom = survey("receipt");
  const w = dom.window;
  try {
    const clicks = clickNext(w);
    await w.eval(script);
    const fields = w.document.forms[0].elements;
    assert.equal(fields.spl_q_rbi_restaurant_num_txt.value, "04217");
    assert.equal(fields.cal_q_rbi_visit_date.value, "08-12-2025");
    assert.equal(fields.dd_q_rbi_visit_time_enum.value, "13");
    assert.equal(fields.onf_q_rbi_order_method_enum.checked, true);
    assert.equal(w.location.hash.slice(1).includes("bonblick"), false);
    assert.ok(clicks() >= 1);
  } finally {
    w.close();
  }
});

test("trägt das Profil in die Sternchenfragen und klickt durch", async () => {
  const dom = survey("question");
  const w = dom.window;
  try {
    const clicks = clickNext(w);
    await w.eval(script);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const stars = [
      ...w.document.querySelectorAll('input[name="q_rbi_rating"]'),
    ];
    assert.equal(stars.find((el) => el.checked)?.value, "4");
    const choice = [
      ...w.document.querySelectorAll('input[name="q_rbi_choice"]'),
    ];
    assert.equal(choice.filter((el) => el.checked).length, 1);
    // A required open question without a stored answer blocks the advance.
    assert.equal(clicks(), 0);
    assert.match(w.document.querySelector("aside").textContent, /Hier fehlt/);
  } finally {
    w.close();
  }
});

test("füllt auch offene Pflichtfelder im Zufallsmodus", async () => {
  const profile = { ...defaultProfile(), mode: "random", comment: "" };
  const url = `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=1&return=0&p=${encodeProfile(profile)}`;
  const dom = new JSDOM(questionForm, { url, runScripts: "outside-only" });
  geometry(dom.window);
  const w = dom.window;
  try {
    const clicks = clickNext(w);
    await w.eval(script);
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.ok(
      w.document.querySelector('textarea[name="q_rbi_comment"]').value.length >
        3,
    );
    assert.ok(clicks() >= 1);
  } finally {
    w.close();
  }
});

test("setzt das Bewertungsgitter auch bei unsichtbaren Radios und mehreren Zeilen", async () => {
  const grid = `<main><form><fieldset><legend>Erforderlich Bitte bewerten Sie</legend>${[
    "Bestellgenauigkeit",
    "Sauberkeit des Restaurants",
  ]
    .map(
      (label, index) =>
        `<div class="ratingGridRow"><span>${label}</span>${[1, 2, 3, 4, 5]
          .map(
            (n) =>
              `<input type="radio" name="q_rbi_grid_${index}" value="${n}">`,
          )
          .join("")}</div>`,
    )
    .join(
      "",
    )}</fieldset><button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form></main>`;
  const profile = {
    ...defaultProfile(),
    ratings: { ...defaultProfile().ratings, order: 2, restaurant: 5 },
  };
  const dom = new JSDOM(grid, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=0&return=0&p=${encodeProfile(profile)}`,
    runScripts: "outside-only",
  });
  const w = dom.window;
  w.Element.prototype.getBoundingClientRect = () => ({
    width: 100,
    height: 20,
  });
  w.HTMLInputElement.prototype.getBoundingClientRect = () => ({
    width: 0,
    height: 0,
  });
  try {
    await w.eval(script);
    const rows = [...w.document.querySelectorAll(".ratingGridRow")];
    assert.equal(rows[0].querySelector("input:checked")?.value, "2");
    assert.equal(rows[1].querySelector("input:checked")?.value, "5");
  } finally {
    w.close();
  }
});

test("faehrt auf der feedless-Folgeseite mit der gespeicherten Sitzung fort", async () => {
  const dom = new JSDOM(questionForm, {
    url: "https://survey3.medallia.eu/?feedless-rbi-bk-non-ee150525aea6b9e989b768eed",
    runScripts: "outside-only",
  });
  const w = dom.window;
  geometry(w);
  try {
    w.localStorage.setItem(
      "bonblick-survey-v1",
      JSON.stringify({
        started: Date.now(),
        receipt: {
          restaurant: "04217",
          date: "2025-12-08",
          time: "12:48",
          method: "6",
        },
        profile: defaultProfile(),
        auto: false,
        autoReturn: false,
        home: "https://liamlangedev.github.io/bonblick/",
        code: "",
      }),
    );
    await w.eval(script);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(
      w.document.querySelectorAll('input[name="q_rbi_rating"]:checked').length,
      1,
    );
    assert.match(
      w.document.querySelector("aside").textContent,
      /Profil eingetragen/,
    );
  } finally {
    w.close();
  }
});

test("waehlt keine Produkte zusammen mit 'My product is not shown here'", async () => {
  const products = ["Whopper", "Big King", "My product is not shown here"];
  const page = `<main><form><fieldset><legend>Erforderlich Welches Produkt haben Sie bestellt?</legend>${products
    .map(
      (label, index) =>
        `<label><input type="checkbox" name="q_rbi_products" value="${index + 1}">${label}</label>`,
    )
    .join(
      "",
    )}</fieldset><button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form></main>`;
  const dom = new JSDOM(page, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=0&return=0&p=${encodeProfile({ ...defaultProfile(), products: ["Big King"] })}`,
    runScripts: "outside-only",
  });
  const w = dom.window;
  geometry(w);
  try {
    await w.eval(script);
    const boxes = [
      ...w.document.querySelectorAll('input[name="q_rbi_products"]'),
    ];
    const checked = boxes
      .filter((el) => el.checked)
      .map((el) => el.parentElement.textContent.trim());
    assert.deepEqual(checked, ["Big King"]);
  } finally {
    w.close();
  }
});

test("entfernt 'My product is not shown here', wenn ein Produkt gewaehlt wird", async () => {
  const page = `<main><form><fieldset><legend>Erforderlich Welches Produkt haben Sie bestellt?</legend><label><input type="checkbox" name="q_rbi_products" value="1" checked>Whopper</label><label><input type="checkbox" name="q_rbi_products" value="9" checked>My product is not shown here</label></fieldset><button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form></main>`;
  const dom = new JSDOM(page, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=0&return=0&p=${encodeProfile({ ...defaultProfile(), products: ["Whopper"] })}`,
    runScripts: "outside-only",
  });
  const w = dom.window;
  geometry(w);
  try {
    await w.eval(script);
    const boxes = [
      ...w.document.querySelectorAll('input[name="q_rbi_products"]'),
    ];
    assert.deepEqual(
      boxes.filter((el) => el.checked).map((el) => el.value),
      ["1"],
    );
  } finally {
    w.close();
  }
});

test("behandelt Einzel-Checkboxen mit eigenem Namen als eine Frage", async () => {
  const list = [
    "King's Steakhouse",
    "Bacon King",
    "Big King",
    "Whopper",
    "Crispy Chicken",
    "Mein Produkt wird hier nicht angezeigt",
  ];
  const page = `<main><form><fieldset><legend>Erforderlich Welches unserer klassischen Produkte haben Sie bestellt?</legend>${list
    .map(
      (label, index) =>
        `<label><input type="checkbox" name="onf_q_rbi_product_enum_${index + 1}" value="${index + 1}">${label}</label>`,
    )
    .join(
      "",
    )}</fieldset><button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form></main>`;
  const dom = new JSDOM(page, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=0&return=0&p=${encodeProfile({ ...defaultProfile(), products: ["Whopper"] })}`,
    runScripts: "outside-only",
  });
  const w = dom.window;
  geometry(w);
  try {
    await w.eval(script);
    const checked = [...w.document.querySelectorAll("input:checked")].map(
      (el) => el.parentElement.textContent.trim(),
    );
    assert.deepEqual(checked, ["Whopper"]);
  } finally {
    w.close();
  }
});

test("waehlt ohne passendes Profilprodukt genau ein echtes Produkt", async () => {
  const list = [
    "King's Steakhouse",
    "Bacon King",
    "Mein Produkt wird hier nicht angezeigt",
  ];
  const page = `<main><form><fieldset><legend>Erforderlich Welches Produkt?</legend>${list
    .map(
      (label, index) =>
        `<label><input type="checkbox" name="onf_q_rbi_product_enum_${index + 1}" value="${index + 1}">${label}</label>`,
    )
    .join("")}</fieldset></form></main>`;
  const dom = new JSDOM(page, {
    url: `${SURVEY}#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6&advance=0&return=0&p=${encodeProfile({ ...defaultProfile(), products: ["Plant-based Whopper"] })}`,
    runScripts: "outside-only",
  });
  const w = dom.window;
  geometry(w);
  try {
    await w.eval(script);
    const checked = [...w.document.querySelectorAll("input:checked")].map(
      (el) => el.parentElement.textContent.trim(),
    );
    assert.equal(checked.length, 1);
    assert.equal(checked[0], "King's Steakhouse");
  } finally {
    w.close();
  }
});

test("laesst fremde Umfragen unberuehrt", async () => {
  const dom = new JSDOM(receiptForm, {
    url: "https://survey3.medallia.eu/?rbi-bk-non&brand=2",
    runScripts: "outside-only",
  });
  const w = dom.window;
  try {
    await w.eval(script);
    assert.equal(w.document.querySelector("input").value, "");
    assert.equal(w.document.querySelector("aside"), null);
  } finally {
    w.close();
  }
});
