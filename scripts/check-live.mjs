import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium, devices } from "playwright";
import { SURVEY } from "../site/receipt.js";
import { defaultProfile, encodeProfile } from "../site/profile.js";

// Serves only the shipped helper, then injects it into the live BK page with
// advance=0. Nothing is submitted; this proves the real filling on the real DOM.
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname.slice(1);
  try {
    const body = readFileSync(`dist/${path}`);
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const browser = await chromium.launch();
try {
  const page = await browser.newPage(devices["Pixel 7"]);
  const handoff = new URL(SURVEY);
  handoff.hash = new URLSearchParams({
    bonblick: "1",
    restaurant: "15016",
    date: "2026-12-05",
    time: "16:56",
    method: "1",
    advance: "0",
    return: "0",
    p: encodeProfile(defaultProfile()),
  }).toString();
  await page.goto(handoff.href);
  const helper = readFileSync("dist/bonblick.user.js", "utf8");
  await page.addScriptTag({ content: helper });
  await page.waitForTimeout(8000);
  const state = await page.evaluate(() => ({
    restaurant: document.querySelector('[name="spl_q_rbi_restaurant_num_txt"]')?.value,
    date: document.querySelector('[name="cal_q_rbi_visit_date"]')?.value,
    time: document.querySelector('[name="dd_q_rbi_visit_time_enum"]')?.value,
    method: document.querySelector('[name="onf_q_rbi_order_method_enum"]:checked')?.value,
    banner: document.querySelector("aside[data-bonblick]")?.textContent,
  }));
  console.log(JSON.stringify(state, null, 2));
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}