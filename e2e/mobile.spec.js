import { test, expect, devices } from "@playwright/test";

test.use({ ...devices["Pixel 7"], defaultBrowserType: "chromium" });

test("liest das Musterbild im mobilen Browser lokal und zeigt den zurückgegebenen Code", async ({
  page,
  baseURL,
}) => {
  const external = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.protocol.startsWith("http") &&
      url.origin !== new URL(baseURL).origin
    )
      external.push(url.origin);
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Hilfe" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Mit Musterbon testen" }).click();
  await expect(page.locator("#summary")).toHaveText(
    "BK-04217 · 08.12.2025 · 12:48 Uhr",
    { timeout: 60000 },
  );
  await expect(page.locator("#setup")).toBeHidden();
  await expect(page.locator("#open-survey")).toBeHidden();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.goto("/#code=TEST-01234");
  await expect(page.locator("#code")).toHaveText("TEST-01234");
  expect(external).toEqual([]);
});

test("öffnet nach der Fotoauswahl mit aktivem Helfer direkt die vorausgefüllte Umfrage", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.dataset.bonblickHelfer = "1";
      document.dispatchEvent(new Event("bonblick-ready"));
    });
  });
  await page.route("https://survey3.medallia.eu/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Testumfrage</p>" }),
  );
  await page.goto("/");
  await page.locator("#gallery").setInputFiles("site/media/musterbon.png");
  await page.waitForURL("https://survey3.medallia.eu/**", { timeout: 60000 });
  const handoff = new URLSearchParams(new URL(page.url()).hash.slice(1));
  expect(Object.fromEntries(handoff)).toEqual({
    bonblick: "1",
    restaurant: "04217",
    date: "2025-12-08",
    time: "12:48",
    method: "1",
  });
});
