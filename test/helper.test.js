import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { SURVEY } from "../site/receipt.js";

const script = readFileSync(
  new URL("../site/bonblick.user.js", import.meta.url),
  "utf8",
);
const form = `<form><input name="spl_q_rbi_restaurant_num_txt"><input name="cal_q_rbi_visit_date" placeholder="DD-MM-YYYY"><select name="dd_q_rbi_visit_time_enum"><option value=""></option><option value="13">12:00 – 12:59</option></select><input type="radio" name="onf_q_rbi_order_method_enum" value="6"></form>`;
test("übernimmt Besuchsdaten und erkennt den von der Umfrage angezeigten Code", async () => {
  const dom = new JSDOM(form, {
    url:
      SURVEY +
      "#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6",
    runScripts: "outside-only",
  });
  const w = dom.window;
  try {
    await w.eval(script);
    const fields = w.document.forms[0].elements;
    assert.equal(fields.spl_q_rbi_restaurant_num_txt.value, "04217");
    assert.equal(fields.cal_q_rbi_visit_date.value, "08-12-2025");
    assert.equal(fields.dd_q_rbi_visit_time_enum.value, "13");
    assert.equal(fields.onf_q_rbi_order_method_enum.checked, true);
    assert.equal(w.location.hash, "");
    w.document.body.replaceChildren(
      w.document.createTextNode(
        "Vielen Dank! Ihr Gutscheincode lautet: TEST-01234",
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(w.document.querySelector("a").hash, "#code=TEST-01234");
  } finally {
    w.close();
  }
});
test("wiederholt die Uhrzeitauswahl, wenn die Umfrage den ersten Klick nicht übernimmt", async () => {
  const dropdown = `<fieldset><button type="button" aria-haspopup="true" aria-expanded="true">Zeit</button><input type="hidden" name="dd_q_rbi_visit_time_enum"><ul><li role="menuitem">12:00 – 12:59</li></ul></fieldset>`;
  const dom = new JSDOM(form.replace(/<select.*?<\/select>/, dropdown), {
    url:
      SURVEY +
      "#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48&method=6",
    runScripts: "outside-only",
  });
  const w = dom.window;
  try {
    const field = w.document.querySelector('[name="dd_q_rbi_visit_time_enum"]');
    const option = w.document.querySelector('[role="menuitem"]');
    const rect = () => ({ width: 100, height: 30 });
    option.getBoundingClientRect = rect;
    let clicks = 0;
    option.addEventListener("click", () => {
      if (++clicks === 2) field.value = "13";
    });
    await w.eval(script);
    assert.equal(clicks, 2);
    assert.equal(field.value, "13");
    assert.match(
      w.document.querySelector("aside").textContent,
      /Besuchsdaten eingetragen/,
    );
  } finally {
    w.close();
  }
});
for (const [label, params, extra, expected] of [
  [
    "mit vollständigem Bon und aktivierter Option",
    "&method=6&advance=1",
    "",
    1,
  ],
  ["ohne Opt-in", "&method=6", "", 0],
  ["ohne Bestellweg", "&advance=1", "", 0],
  [
    "mit unbeantwortetem Pflichtfeld",
    "&method=6&advance=1",
    '<input name="feedback" required>',
    0,
  ],
]) {
  test(`Bonseite: Weiter ${label}`, async () => {
    const dom = new JSDOM(
      form.replace(
        "</form>",
        `${extra}<button id="buttonNext" name="forward_main-pager" type="submit">Weiter</button></form>`,
      ),
      {
        url:
          SURVEY +
          "#bonblick=1&restaurant=04217&date=2025-12-08&time=12:48" +
          params,
        runScripts: "outside-only",
      },
    );
    try {
      const w = dom.window;
      let clicks = 0;
      w.document.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        ++clicks;
        assert.equal(
          w.document.querySelector('[name="dd_q_rbi_visit_time_enum"]').value,
          "13",
        );
        assert.equal(w.location.hash, "");
      });
      await w.eval(script);
      await w.eval(script);
      assert.equal(clicks, expected);
      assert.equal(
        w.document.querySelector('[name="feedback"]')?.value ?? "",
        "",
      );
    } finally {
      dom.window.close();
    }
  });
}

test("lässt die Umfrage ohne Bonblick-Übergabe unberührt", async () => {
  const dom = new JSDOM(form, { url: SURVEY, runScripts: "outside-only" });
  try {
    await dom.window.eval(script);
    assert.equal(dom.window.document.querySelector("input").value, "");
    assert.equal(dom.window.document.querySelector("aside"), null);
  } finally {
    dom.window.close();
  }
});
