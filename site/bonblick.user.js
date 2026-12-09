// ==UserScript==
// @name         Bonblick · BK-Formularhilfe
// @namespace    https://liamlangedev.github.io/bonblick/
// @version      1.1.0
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
  const MAX_AGE = 90 * 60 * 1000;

  const isOwnPage =
    location.pathname.includes("/bonblick/") ||
    location.pathname === "/" ||
    location.port === "4173";
  if (location.origin !== SURVEY_ORIGIN) {
    if (!isOwnPage) return;
    // Marks the helper as installed for the Bonblick page.
    document.documentElement.dataset.bonblickHelfer = "1";
    document.documentElement.dataset.bonblickAdvance = "1";
    document.dispatchEvent(new Event("bonblick-ready"));
    return;
  }

  const query = new URLSearchParams(location.search);
  if (!query.has("rbi-bk-non") || query.get("brand") !== "2") {
    localStorage.removeItem(SESSION_KEY);
    return;
  }

  const hash = new URLSearchParams(location.hash.slice(1));
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const apps = (value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();
  const prune = (text) =>
    apps(text)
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
      /* Continue without persistence when storage is blocked. */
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
      // decodeURIComponent decodes UTF-8 without needing TextDecoder.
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
      await pause(80);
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
        "padding:12px 20px;background:#183d30;color:white;font:600 15px/1.5 system-ui;text-align:center;";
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

  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      getComputedStyle(el).visibility !== "hidden"
    );
  };
  const groupOf = (el) =>
    el.closest("fieldset") || el.closest('[role="group"]') || el.parentElement;
  const captionOf = (el) => prune(groupOf(el)?.innerText);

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
  const labelOf = (el) =>
    apps(
      el.getAttribute("aria-label") || el.parentElement?.innerText || el.value,
    );

  function ratingKey(caption) {
    if (/bestellgenauigkeit|genauigkeit/i.test(caption)) return "order";
    if (/sauberkeit|restaurant|hygiene/i.test(caption)) return "restaurant";
    if (/preis|leistung/i.test(caption)) return "price";
    if (
      /servicegeschwindigkeit|geschwindigkeit|wartezeit|schnell/i.test(caption)
    )
      return "speed";
    if (/freundlichkeit|personal|mitarbeiter/i.test(caption)) return "staff";
    return "standard";
  }

  function fillQuestions(profile) {
    if (!profile || profile.auto === false) return;
    const random = profile.mode === "random";
    const inputs = [
      ...document.querySelectorAll(
        "input:not([type=hidden]), textarea, select",
      ),
    ].filter(
      (el) => visible(el) && !el.disabled && el.name && /rbi/i.test(el.name),
    );
    const groups = new Map();
    for (const el of inputs) {
      if (el.type === "range") {
        if (!el.value || el.value === el.min)
          setValue(el, profile.recommend ?? 8);
        continue;
      }
      if (el.type === "radio" || el.type === "checkbox") {
        if (!groups.has(el.name)) groups.set(el.name, []);
        groups.get(el.name).push(el);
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
          [...el.options].find((item) => apps(item.text) === apps(value)) ||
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
            "Schneller Service",
            "Alles gut, gerne wieder",
            "Essen war warm und frisch",
          ]),
        );
    }
    for (const els of groups.values()) {
      if (els.some((el) => el.checked)) continue;
      const caption = captionOf(els[0]);
      if (els[0].type === "checkbox") {
        const wanted = profile.products || [];
        const match = els.find((el) =>
          wanted.some((product) => labelOf(el).includes(product)),
        );
        (match || (random ? randomItem(els) : els[0])).click();
        continue;
      }
      if (els.length === 5 && els.every((el) => /^[1-5]$/.test(el.value))) {
        const stars = random
          ? 3 + Math.floor(Math.random() * 3)
          : Number(profile.ratings?.[ratingKey(caption)] || 4);
        const pick = els.find((el) => el.value === String(stars)) || els[3];
        pick.click();
        continue;
      }
      const saved = profile.choices?.[caption];
      const match = saved && els.find((el) => labelOf(el).includes(saved));
      (match || (random ? randomItem(els) : els[0])).click();
    }
  }

  function firstMissing(form) {
    const invalid = form.querySelector(':invalid, [aria-invalid="true"]');
    if (invalid) return captionOf(invalid) || "Pflichtfeld";
    for (const fieldset of form.querySelectorAll("fieldset")) {
      if (!/Erforderlich/i.test(fieldset.innerText || "")) continue;
      if (fieldset.querySelector(":checked")) continue;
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
      return prune(fieldset.innerText) || "Pflichtfeld";
    }
    return "";
  }

  function nextButton(form) {
    const button = form.querySelector(
      'button#buttonNext[type="submit"][name="forward_main-pager"], button#buttonNext',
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
      const blocker = firstMissing(form);
      if (blocker) {
        banner(`Hier fehlt: ${blocker}`, "");
        return;
      }
      const next = nextButton(form);
      if (!next) {
        await pause(300);
        continue;
      }
      const before = location.href;
      next.click();
      for (let wait = 0; wait < 25 && location.href === before; wait++)
        await pause(100);
      if (location.href !== before || !form.isConnected) return;
    }
    banner("BK bleibt auf dieser Seite. Tippe selbst auf „Weiter“.", "");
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
      // The live survey renders this field as a custom dropdown over a hidden input.
      const group = timeField.closest("fieldset") || timeField.parentElement;
      const hour = time.slice(0, 2);
      const selected = () => timeField.value === timeValue;
      await until(() => group.querySelector("[aria-haspopup]"), 5000);
      for (let attempt = 0; attempt < 4 && !selected(); attempt++) {
        const trigger = [...group.querySelectorAll("[aria-haspopup]")].find(
          visible,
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
                visible(el) && el.textContent.trim().startsWith(`${hour}:00`),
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
      if (radio && !radio.checked) radio.click();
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
  if (session.auto) await advance();
  else if (session.profile)
    banner("Profil eingetragen. Klicke selbst auf „Weiter“.");
})();
