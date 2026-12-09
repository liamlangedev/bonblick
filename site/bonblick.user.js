// ==UserScript==
// @name         Bonblick · BK-Formularhilfe
// @namespace    https://liamlangedev.github.io/bonblick/
// @version      1.1.5
// @updateURL    https://liamlangedev.github.io/bonblick/bonblick.user.js
// @downloadURL  https://liamlangedev.github.io/bonblick/bonblick.user.js
// @description  Trägt Besuchsdaten und dein gespeichertes Antwortprofil in die BK-Umfrage ein und holt den Validierungscode.
// @match        *://*/*
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==

(async function () {
  "use strict";
  const HOME = "https://liamlangedev.github.io/bonblick/";
  const SURVEY_ORIGIN = "https://survey3.medallia.eu";
  const SESSION_KEY = "bonblick-survey-v1";
  const MAX_AGE = 120 * 60 * 1000;

  const isOwnPage =
    location.pathname.includes("/bonblick/") || location.port === "4173";
  if (location.origin !== SURVEY_ORIGIN) {
    if (!isOwnPage) return;
    document.documentElement.dataset.bonblickHelfer = "1";
    document.documentElement.dataset.bonblickVorlauf = "1";
    document.dispatchEvent(new Event("bonblick-bereit"));
    document.dispatchEvent(new Event("bonblick-ready"));
    return;
  }

  const query = new URLSearchParams(location.search);
  // Die erste Seite läuft als ?rbi-bk-non&brand=2, alle Folgeseiten als ?feedless-rbi-bk-non-<id>.
  const isBK =
    query.get("brand") === "2" ||
    [...query.keys()].some((key) => key.startsWith("feedless-rbi-bk-non"));
  if (!isBK) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }

  const hash = new URLSearchParams(location.hash.slice(1));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const text = (el) => el?.innerText || el?.textContent || "";
  // Nur sichtbarer Text zählt: Die Übersetzungen der Umfrage stehen als JSON im
  // Seitenquelltext und enthalten den Warntext immer.
  const attentionShown = () =>
    /Ein oder mehrere Elemente auf dieser Seite erfordern/i.test(
      document.body?.innerText || "",
    );
  const clean = (value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();
  const prune = (text) =>
    clean(text)
      .replace(/^Erforderlich\s*/i, "")
      .slice(0, 90);

  function loadSession() {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_KEY));
      return session && Date.now() - session.started <= MAX_AGE
        ? session
        : null;
    } catch {
      return null;
    }
  }
  function saveSession(value) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    } catch {
      /* Ohne Persistenz läuft der Besuch trotzdem. */
    }
  }

  function safeHome(value) {
    try {
      const url = new URL(value || "");
      return url.protocol.startsWith("http") ? url.origin + url.pathname : HOME;
    } catch {
      return HOME;
    }
  }
  function homeUrl() {
    return session?.home || HOME;
  }

  function readProfile() {
    const raw = hash.get("p");
    if (!raw) return null;
    try {
      const padded = raw.replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(padded + "===".slice((padded.length + 3) % 4));
      const json = decodeURIComponent(
        [...binary]
          .map((char) => "%" + char.charCodeAt(0).toString(16).padStart(2, "0"))
          .join(""),
      );
      const profile = JSON.parse(json);
      return profile && typeof profile === "object" ? profile : null;
    } catch {
      return null;
    }
  }

  function startSession() {
    if (hash.get("bonblick") !== "1") return null;
    const receipt = {
      restaurant: hash.get("restaurant") || "",
      date: hash.get("date") || "",
      time: hash.get("time") || "",
      method: hash.get("method") || "",
    };
    if (
      !/^\d{2,8}$/.test(receipt.restaurant) ||
      !/^20\d\d-\d\d-\d\d$/.test(receipt.date) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(receipt.time) ||
      !/^[1-8]?$/.test(receipt.method)
    )
      return null;
    const session = {
      started: Date.now(),
      receipt,
      profile: readProfile(),
      auto: hash.get("advance") === "1",
      autoReturn: hash.get("return") !== "0",
      home: safeHome(hash.get("home")),
      code: "",
    };
    saveSession(session);
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    return session;
  }

  const session = startSession() || loadSession();
  if (!session) return;

  async function until(find, timeout = 3000) {
    const end = Date.now() + timeout;
    do {
      const value = find();
      if (value) return value;
      await sleep(80);
    } while (Date.now() < end);
    return null;
  }

  function banner(message, code) {
    let note = document.querySelector("aside[data-bonblick]");
    if (!note) {
      note = document.createElement("aside");
      note.dataset.bonblick = "1";
      note.setAttribute("role", "status");
      note.style.cssText =
        "padding:12px 20px;background:#183d30;color:white;font:600 15px/1.5 system-ui;text-align:center";
      document.body.prepend(note);
    }
    note.textContent = "Bonblick · " + message;
    if (code) {
      const link = document.createElement("a");
      link.href = homeUrl() + "#" + new URLSearchParams({ code });
      link.textContent = "Code in Bonblick öffnen ↗";
      link.style.cssText = "display:block;margin-top:6px;color:#dbf58a";
      note.append(link);
    }
    return note;
  }

  const shown = (el) => {
    const rect = el.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      getComputedStyle(el).visibility !== "hidden"
    );
  };
  // Die Zellen des Bewertungsgitters liegen hinter gestylten Labels; die Radios
  // selbst können unsichtbar sein, der umgebende Fragenblock aber nicht.
  const dims = (el) => {
    const rect = el?.getBoundingClientRect?.();
    return rect && (rect.width > 0 || rect.height > 0) ? rect : null;
  };
  const usable = (el) => {
    if (el.disabled || el.hidden || el.type === "hidden") return false;
    if (getComputedStyle(el).display === "none") return false;
    if (el.closest("[hidden]")) return false;
    return Boolean(dims(el) || dims(el.closest("fieldset")));
  };
  const groupOf = (el) =>
    el.closest("fieldset") || el.closest('[role="group"]') || el.parentElement;
  const captionOf = (el) => prune(text(groupOf(el)));
  const labelOf = (el) =>
    clean(el.getAttribute("aria-label") || text(el.parentElement) || el.value);

  // Die Bewertungszellen sind gestylte Labels/Kacheln; ein reines input.click()
  // wird von React-Surveys teils ignoriert, deshalb zusätzlich die Zelle tippen.
  function choose(input) {
    if (input.checked) return true;
    input.click();
    if (input.checked) return true;
    const cell =
      input.closest("label") ||
      input.closest(
        '[role="radio"], [role="checkbox"], button, li, td, [class*="rowOption"], [class*="Option"]',
      );
    cell?.click();
    if (!input.checked)
      input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return input.checked;
  }

  function setValue(input, value) {
    input.focus();
    const proto =
      input instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(
      input,
      String(value),
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.blur();
  }
  const randomItem = (list) => list[Math.floor(Math.random() * list.length)];
  const EXCLUSIVE =
    /not shown here|wird hier nicht angezeigt|nicht (?:hier )?(?:aufgeführt|gelistet|enthalten|angezeigt)|keines|keine der|sonstiges|andere|other|none/i;
  const ratingKey = (caption) => {
    if (/bestellgenauigkeit|genauigkeit/i.test(caption)) return "order";
    if (/sauberkeit|restaurant|hygiene/i.test(caption)) return "restaurant";
    if (/preis|leistung/i.test(caption)) return "price";
    if (
      /servicegeschwindigkeit|geschwindigkeit|wartezeit|schnell/i.test(caption)
    )
      return "speed";
    if (/freundlichkeit|personal|mitarbeiter/i.test(caption)) return "staff";
    return "standard";
  };

  // Eine Zeile kann fünf Radios tragen (Sterne bzw. Gitterspalten 1–5).
  function splitRows(radios) {
    if (!radios.length) return [];
    if (radios.length <= 8 && radios.every((el) => /^[1-5]$/.test(el.value)))
      return [radios];
    const rows = [];
    let row = [];
    for (const el of radios) {
      if (row.length && el.value === row[0].value) {
        rows.push(row);
        row = [];
      }
      row.push(el);
    }
    if (row.length) rows.push(row);
    return rows;
  }

  function fillQuestions(profile) {
    if (!profile || profile.auto === false) return;
    const random = profile.mode === "random";
    const controls = [
      ...document.querySelectorAll("input, textarea, select"),
    ].filter((el) => el.name && /rbi/i.test(el.name) && usable(el));
    const radioRows = [];
    const boxGroups = new Map();
    for (const el of controls) {
      if (el.type === "range") {
        if (!el.value || el.value === el.min)
          setValue(el, profile.recommend ?? 8);
        continue;
      }
      if (el.type === "radio") {
        const row =
          el.closest("tr") ||
          el.closest('[class*="rowOption"], [class*="ratingGridRow"]');
        const list = radioRows.find((entry) =>
          row ? entry.row === row : entry.name === el.name,
        );
        if (list) list.el.push(el);
        else radioRows.push({ row, name: el.name, el: [el] });
        continue;
      }
      if (el.type === "checkbox") {
        // Jede Zeile hat hier einen eigenen Feldnamen; gruppiert wird nach Frage.
        const block =
          el.closest("fieldset") ||
          el.closest('[role="group"]') ||
          el.parentElement?.parentElement ||
          el.parentElement;
        if (!boxGroups.has(block)) boxGroups.set(block, []);
        boxGroups.get(block).push(el);
        continue;
      }
      if (el.value) continue;
      const caption = captionOf(el);
      const commentish =
        /gefallen|verbessern|kommentar|anmerkung|sonstiges/i.test(caption);
      const value = commentish
        ? profile.comment
        : profile.choices?.[caption] || "";
      if (el instanceof HTMLSelectElement) {
        if (!value && !random) continue;
        const option =
          [...el.options].find((item) => clean(item.text) === clean(value)) ||
          [...el.options].find((item) => item.value);
        if (option) {
          el.value = option.value;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
        continue;
      }
      if (value) setValue(el, value);
      else if (random)
        setValue(
          el,
          randomItem([
            "Schneller Service, freundliches Team.",
            "Alles gut, ich komme gern wieder.",
            "Essen war warm und frisch.",
          ]),
        );
    }

    for (const entry of radioRows) {
      if (entry.el.some((el) => el.checked)) continue;
      for (const row of splitRows(entry.el)) {
        if (row.some((el) => el.checked)) continue;
        const caption = prune(
          text(row[0].closest("tr") || entry.row || groupOf(row[0])),
        );
        const stars =
          row.length === 5 && row.every((el) => /^[1-5]$/.test(el.value));
        if (stars) {
          const want = random
            ? 3 + Math.floor(Math.random() * 3)
            : Number(profile.ratings?.[ratingKey(caption)] || 4);
          choose(row.find((el) => el.value === String(want)) || row[3]);
          continue;
        }
        const saved = profile.choices?.[caption];
        const match = saved && row.find((el) => labelOf(el).includes(saved));
        choose(match || (random ? randomItem(row) : row[0]));
      }
    }

    for (const els of boxGroups.values()) {
      // "Mein Produkt wird hier nicht angezeigt" schließt jede Produktwahl aus
      // und umgekehrt; gesetzt wird immer nur eine der beiden Arten.
      const exclusive = (el) => EXCLUSIVE.test(labelOf(el));
      const products = els.filter((el) => !exclusive(el));
      const picked = products.filter((el) => el.checked);
      const wanted = profile.products || [];
      const matches = products.filter((el) =>
        wanted.some((product) => labelOf(el).includes(product)),
      );
      if (matches.length) {
        for (const el of els.filter((el) => exclusive(el) && el.checked))
          el.click();
        for (const el of picked) if (!matches.includes(el)) el.click();
        for (const el of matches.slice(0, Math.max(1, wanted.length)))
          if (!el.checked) choose(el);
        continue;
      }
      if (picked.length) {
        for (const el of els.filter((el) => exclusive(el) && el.checked))
          el.click();
        continue;
      }
      if (els.some((el) => el.checked)) continue;
      choose((random ? randomItem(products) : products[0]) || els[0]);
    }
  }

  function firstMissing(form) {
    const invalid = form.querySelector(':invalid, [aria-invalid="true"]');
    if (invalid) return captionOf(invalid) || "Pflichtfeld";
    for (const fieldset of form.querySelectorAll("fieldset")) {
      if (!/Erforderlich/i.test(text(fieldset))) continue;
      if (fieldset.querySelector(':checked, [aria-checked="true"]')) continue;
      if (
        [
          ...fieldset.querySelectorAll(
            "input:not([type=radio]):not([type=checkbox]), textarea",
          ),
        ].some((el) => el.value)
      )
        continue;
      if ([...fieldset.querySelectorAll("select")].some((el) => el.value))
        continue;
      return prune(text(fieldset)) || "Pflichtfeld";
    }
    return "";
  }

  function nextButton(form) {
    const button = form.querySelector(
      'button#buttonNext[type="submit"][name="forward_main-pager"], button#buttonNext, button[name="forward_main-pager"]',
    );
    return button &&
      !button.disabled &&
      button.getAttribute("aria-disabled") !== "true"
      ? button
      : null;
  }

  async function advance() {
    if (!session.auto) return;
    const form = await until(
      () =>
        document.querySelector("main form") || document.querySelector("form"),
      15000,
    );
    if (!form) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      fillQuestions(session.profile);
      await sleep(150);
      fillQuestions(session.profile);
      const blocker = firstMissing(form);
      if (blocker) {
        banner(
          `Hier fehlt noch: ${blocker}. Antippen, den Rest übernimmt Bonblick.`,
        );
        return;
      }
      const next = nextButton(form);
      if (!next) {
        await sleep(300);
        continue;
      }
      const before = location.href;
      next.click();
      for (let wait = 0; wait < 25 && location.href === before; wait++)
        await sleep(100);
      if (location.href !== before) return;
      // Ein Seitenwechsel ohne neue URL: Die Fragen sind ausgetauscht.
      if (!form.isConnected) return;
      // Wurde nur die Aufmerksamkeitsprüfung gezeigt, ist die Seite unverändert fertig.
      if (
        !next.isConnected ||
        /Aufmerksamkeit/i.test(document.body?.textContent || "")
      )
        return;
    }
    banner("BK bleibt auf dieser Seite. Bitte selbst auf „Weiter“ tippen.");
  }

  function watchCode() {
    if (session.code) return;
    const label =
      /(?:validierung[s-]*code|bestätigung[s-]*code|gutschein[\s-]*code|feedback[\s-]*code|aktionscode|einlösecode|validation code|redemption code|coupon code)\s*(?:(?:lautet|ist|is)\s*)?[:#–-]?\s*([A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9])\b/gi;
    let scheduled = false;
    const check = () => {
      scheduled = false;
      const text = document.body.innerText || document.body.textContent || "";
      const matches = [...text.matchAll(label)]
        .map((match) => match[1])
        .filter((code) => /\d/.test(code));
      if (new Set(matches).size !== 1) return;
      observer.disconnect();
      session.code = matches[0];
      saveSession(session);
      banner(`Validierungscode ${session.code} gefunden.`, session.code);
      if (session.autoReturn) {
        setTimeout(
          () =>
            location.assign(
              homeUrl() + "#" + new URLSearchParams({ code: session.code }),
            ),
          2500,
        );
      }
    };
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(check, 150);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    check();
  }

  async function fillReceipt() {
    const { restaurant, date, time, method } = session.receipt;
    const restaurantInput = document.querySelector(
      'input[name="spl_q_rbi_restaurant_num_txt"]',
    );
    if (!restaurantInput || restaurantInput.value) return false;
    setValue(restaurantInput, restaurant);
    const dateInput = document.querySelector(
      'input[name="cal_q_rbi_visit_date"]',
    );
    const [year, month, day] = date.split("-");
    const format = dateInput?.placeholder?.toUpperCase() || "TT-MM-JJJJ";
    const localDate = format
      .replace(/YYYY|JJJJ/g, year)
      .replace(/MM/g, month)
      .replace(/DD|TT/g, day);
    setValue(dateInput, dateInput?.type === "date" ? date : localDate);
    const timeValue = String(Number(time.slice(0, 2)) + 1);
    const timeField = document.querySelector(
      '[name="dd_q_rbi_visit_time_enum"]',
    );
    if (timeField instanceof HTMLSelectElement) {
      timeField.value = timeValue;
      timeField.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (timeField) {
      const group = timeField.closest("fieldset") || timeField.parentElement;
      const hour = time.slice(0, 2);
      const selected = () => timeField.value === timeValue;
      await until(() => group.querySelector("[aria-haspopup]"), 5000);
      for (let attempt = 0; attempt < 4 && !selected(); attempt++) {
        const trigger = [...group.querySelectorAll("[aria-haspopup]")].find(
          shown,
        );
        if (trigger?.getAttribute("aria-expanded") === "false") trigger.click();
        const option = await until(
          () =>
            [
              ...document.querySelectorAll(
                '[role="menuitem"], [role="option"]',
              ),
            ].find(
              (el) =>
                shown(el) && el.textContent.trim().startsWith(`${hour}:00`),
            ),
          1200,
        );
        option?.click();
        await until(selected, 500);
      }
    }
    if (method) {
      const radio = document.querySelector(
        `input[type="radio"][name="onf_q_rbi_order_method_enum"][value="${method}"]`,
      );
      if (radio) choose(radio);
    }
    return true;
  }

  watchCode();
  await until(
    () => document.querySelector("main form") || document.querySelector("form"),
    15000,
  );
  if (document.querySelector('input[name="spl_q_rbi_restaurant_num_txt"]'))
    await fillReceipt();
  fillQuestions(session.profile);
  if (attentionShown()) {
    banner(
      "BK verlangt eine Bestätigung. Bitte kurz das Kästchen auf der Seite antippen.",
    );
    return;
  }
  if (session.auto) await advance();
  else if (session.profile)
    banner("Profil eingetragen. Bitte selbst auf „Weiter“ tippen.");
})();
