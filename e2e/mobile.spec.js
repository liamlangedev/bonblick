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
      document.documentElement.dataset.bonblickAdvance = "1";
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
    advance: "1",
  });
});

for (const method of ["", "6"]) {
  test(`merkt sich die Terminal-Voreinstellung und behält einen erkannten Bestellweg (${method || "kein Aufdruck"})`, async ({
    page,
  }) => {
    await page.route("https://survey3.medallia.eu/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>Testumfrage</p>" }),
    );
    await page.goto("/");
    const terminal = page.getByRole("checkbox", {
      name: "Standard: Bestellterminal",
    });
    await expect(terminal).not.toBeChecked();
    await terminal.check();
    const advance = page.getByRole("checkbox", {
      name: "Direkt zu den Feedbackfragen",
    });
    await expect(advance).toBeChecked();
    await advance.uncheck();
    await page.reload();
    await expect(advance).not.toBeChecked();
    await advance.check();
    await page.reload();
    await expect(terminal).toBeChecked();
    await expect(advance).toBeChecked();
    await page.evaluate((method) => {
      sessionStorage.setItem(
        "bonblick-setup-visit",
        JSON.stringify({
          values: {
            restaurant: "04217",
            date: "2025-12-08",
            time: "12:48",
            method,
          },
          until: Date.now() + 600000,
        }),
      );
    }, method);
    await page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.dataset.bonblickHelfer = "1";
        document.documentElement.dataset.bonblickAdvance = "1";
        document.dispatchEvent(new Event("bonblick-ready"));
      }),
    );
    await page.reload({ waitUntil: "commit" });
    await page.waitForURL("https://survey3.medallia.eu/**");
    const handoff = new URLSearchParams(new URL(page.url()).hash.slice(1));
    expect(handoff.get("method")).toBe(method || "1");
    expect(handoff.get("advance")).toBe("1");
  });
}
