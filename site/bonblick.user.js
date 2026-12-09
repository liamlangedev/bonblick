// ==UserScript==
// @name         Bonblick · BK-Formularhilfe
// @namespace    https://liamlangedev.github.io/bonblick/
// @version      1.0.3
// @updateURL    https://liamlangedev.github.io/bonblick/bonblick.user.js
// @downloadURL  https://liamlangedev.github.io/bonblick/bonblick.user.js
// @description  Übernimmt geprüfte Besuchsdaten aus Bonblick in die deutsche BK-Umfrage.
// @match        https://survey3.medallia.eu/*
// @match        https://liamlangedev.github.io/bonblick/*
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==

(async function () {
  "use strict";
  if (
    location.origin === "https://liamlangedev.github.io" &&
    location.pathname.startsWith("/bonblick/")
  ) {
    document.documentElement.dataset.bonblickHelfer = "1";
    document.documentElement.dataset.bonblickAdvance = "1";
    document.dispatchEvent(new Event("bonblick-ready"));
    return;
  }
  if (location.origin !== "https://survey3.medallia.eu") return;
  const survey = new URLSearchParams(location.search);
  const isBK = survey.has("rbi-bk-non") && survey.get("brand") === "2";
  const fields = new URLSearchParams(location.hash.slice(1));
  const sessionKey = "bonblick-return-until";
  if (!isBK && [...survey.keys()].some((key) => key.startsWith("rbi-"))) {
    sessionStorage.removeItem(sessionKey);
    return;
  }
  if (!isBK || fields.get("bonblick") !== "1") {
    if (Number(sessionStorage.getItem(sessionKey)) > Date.now()) watchForCode();
    return;
  }
  const restaurant = fields.get("restaurant") || "";
  const date = fields.get("date") || "";
  const time = fields.get("time") || "";
  const method = fields.get("method") || "";
  const advance = fields.get("advance") === "1";
  if (
    !/^\d{2,8}$/.test(restaurant) ||
    !/^20\d\d-\d\d-\d\d$/.test(date) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    !/^[1-8]?$/.test(method)
  )
    return;
  history.replaceState(history.state, "", location.pathname + location.search);
  sessionStorage.setItem(sessionKey, String(Date.now() + 3600000));
  watchForCode();

  function watchForCode() {
    const label =
      /(?:validierung[s-]*code|bestätigung[s-]*code|gutschein[\s-]*code|feedback[\s-]*code|aktionscode|einlösecode|validation code|redemption code|coupon code|(?:ihr|dein|your)\s+code)\s*(?:(?:lautet|ist|is)\s*)?[:#–-]?\s*([A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9])\b/gi;
    let returnLink;
    const codePattern = /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/i;
    function offerReturn(code) {
      if (returnLink) returnLink.remove();
      returnLink = document.createElement("a");
      returnLink.textContent = `Code ${code} in Bonblick öffnen ↗`;
      returnLink.href =
        "https://liamlangedev.github.io/bonblick/#" +
        new URLSearchParams({ code });
      returnLink.rel = "noreferrer";
      returnLink.style.cssText =
        "display:block;padding:14px;text-align:center;color:white;background:#183d30;font:600 16px system-ui";
      returnLink.addEventListener(
        "click",
        () => sessionStorage.removeItem(sessionKey),
        { once: true },
      );
      document.body.prepend(returnLink);
    }
    document.addEventListener("selectionchange", () => {
      if (Date.now() > Number(sessionStorage.getItem(sessionKey))) return;
      const selection = window.getSelection()?.toString().trim() || "";
      if (codePattern.test(selection) && /\d/.test(selection))
        offerReturn(selection);
    });
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(check, 150);
    });
    function check() {
      scheduled = false;
      if (Date.now() > Number(sessionStorage.getItem(sessionKey)))
        return observer.disconnect();
      const text = document.body.innerText || document.body.textContent;
      const matches = [...text.matchAll(label)]
        .map((match) => match[1])
        .filter((code) => /\d/.test(code));
      if (new Set(matches).size !== 1) return;
      observer.disconnect();
      offerReturn(matches[0]);
    }
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    check();
  }

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(find, timeout = 3000) {
    const end = Date.now() + timeout;
    do {
      const value = find();
      if (value) return value;
      await pause(80);
    } while (Date.now() < end);
    return null;
  }
  function fillText(input, value) {
    if (!input || input.disabled) return false;
    input.focus();
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.blur();
    return input.value === value;
  }
  function showStatus(message) {
    const note = document.createElement("aside");
    note.setAttribute("role", "status");
    note.style.cssText =
      "padding:12px 20px;background:#183d30;color:white;font:600 15px/1.5 system-ui;text-align:center;";
    note.textContent = "Bonblick · " + message;
    document.body.prepend(note);
  }
  const restaurantInput = await until(
    () => document.querySelector('input[name="spl_q_rbi_restaurant_num_txt"]'),
    15000,
  );
  if (!restaurantInput) {
    showStatus(
      "Die Eingabefelder sind nicht verfügbar. Bitte prüfe die Umfrageseite.",
    );
    return;
  }
  const missing = [];
  if (!fillText(restaurantInput, restaurant)) missing.push("Restaurantnummer");
  const dateInput = document.querySelector(
    'input[name="cal_q_rbi_visit_date"]',
  );
  const [year, month, day] = date.split("-");
  const format = dateInput?.placeholder?.toUpperCase() || "TT-MM-JJJJ";
  const localDate = format
    .replace(/YYYY|JJJJ/g, year)
    .replace(/MM/g, month)
    .replace(/DD|TT/g, day);
  const expectedDate = dateInput?.type === "date" ? date : localDate;
  if (!fillText(dateInput, expectedDate)) missing.push("Datum");

  const hour = time.slice(0, 2);
  const timeValue = String(Number(hour) + 1);
  const timeField = document.querySelector('[name="dd_q_rbi_visit_time_enum"]');
  if (timeField instanceof HTMLSelectElement) {
    timeField.value = timeValue;
    timeField.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (timeField) {
    const group = timeField.closest("fieldset") || timeField.parentElement;
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        getComputedStyle(el).visibility === "visible"
      );
    };
    const selected = () =>
      document.querySelector('[name="dd_q_rbi_visit_time_enum"]')?.value ===
      timeValue;
    // The desktop and mobile menus can both be mounted while the survey
    // initializes. Re-resolve the visible control and verify the committed value.
    await until(() => group.querySelector("[aria-haspopup]"));
    for (let attempt = 0; attempt < 4 && !selected(); attempt++) {
      const trigger = [...group.querySelectorAll("[aria-haspopup]")].find(
        visible,
      );
      if (trigger?.getAttribute("aria-expanded") === "false") trigger.click();
      const option = await until(
        () =>
          [
            ...document.querySelectorAll('[role="menuitem"], [role="option"]'),
          ].find(
            (el) =>
              visible(el) && el.textContent.trim().startsWith(`${hour}:00`),
          ),
        900,
      );
      option?.click();
      await until(selected, 400);
    }
  }
  if (
    !(await until(
      () =>
        document.querySelector('[name="dd_q_rbi_visit_time_enum"]')?.value ===
        timeValue,
      600,
    ))
  )
    missing.push("Uhrzeit");
  const radio =
    method &&
    document.querySelector(
      `input[type="radio"][name="onf_q_rbi_order_method_enum"][value="${method}"]`,
    );
  if (radio && !radio.checked) radio.click();
  if (!radio?.checked) missing.push("Bestellweg");
  if (missing.length) {
    showStatus(`Bitte ergänze ${missing.join(", ")} und prüfe deine Angaben.`);
    return;
  }
  const form = restaurantInput.form;
  // Only advance the known receipt page, once per handoff. Never click a
  // different button, retry a submission, or answer a feedback question.
  if (advance && form) {
    const readyButton = () => {
      if (
        !form.isConnected ||
        dateInput?.form !== form ||
        timeField?.form !== form ||
        radio?.form !== form ||
        restaurantInput.value !== restaurant ||
        dateInput.value !== expectedDate ||
        timeField.value !== timeValue ||
        !radio.checked ||
        form.querySelector(':invalid, [aria-invalid="true"]')
      )
        return null;
      return form.querySelector(
        'button#buttonNext[type="submit"][name="forward_main-pager"]:not(:disabled, [aria-disabled="true"])',
      );
    };
    const next = readyButton() || (await until(readyButton, 1800));
    if (next) {
      next.click();
      setTimeout(() => {
        if (document.contains(restaurantInput) && readyButton() === next) {
          showStatus(
            "BK ist auf der Bonseite geblieben. Prüfe die Meldung im Formular und tippe bei Bedarf auf „Weiter“.",
          );
        }
      }, 4500);
      return;
    }
  }
  showStatus(
    advance
      ? "Automatisches Weiter nicht möglich. Prüfe die Pflichtfelder und tippe auf „Weiter“."
      : "Besuchsdaten eingetragen. Prüfe die Angaben und fahre mit deinem Feedback fort.",
  );
})();
