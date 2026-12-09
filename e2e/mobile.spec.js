import { test, expect, devices } from "@playwright/test";

test.use({ ...devices["Pixel 7"], defaultBrowserType: "chromium" });

const helper = () =>
  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.dataset.bonblickHelfer = "1";
    document.documentElement.dataset.bonblickAdvance = "1";
    document.dispatchEvent(new Event("bonblick-ready"));
  });

test("liest einen Bon lokal, zeigt das Profil und den zurückgegebenen Code", async ({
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
  await expect(page.locator("#profile-line")).toContainText("4/5");
  await page.getByRole("button", { name: "Hilfe" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Mit Musterbon testen" }).click();
  await expect(page.locator("#summary")).toHaveText(
    "BK-04217 · 08.12.2025 · 12:48 Uhr",
    {
      timeout: 60000,
    },
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.goto("/#code=TEST-01234");
  await expect(page.locator("#code")).toHaveText("TEST-01234");
  expect(external).toEqual([]);
});

test("speichert Profiländerungen und schickt sie mit der Umfrage mit", async ({
  page,
}) => {
  await page.addInitScript(helper);
  await page.route("https://survey3.medallia.eu/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Testumfrage</p>" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Profil bearbeiten" }).click();
  await page.locator("#rating-speed").selectOption("2");
  await page.locator("#editor-product").selectOption("Big King");
  await page.locator("#editor-comment").fill("Team war top.");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.locator("#profile-line")).toContainText("Big King");
  await page.reload();
  await expect(page.locator("#profile-line")).toContainText("Big King");
  await page.locator("#gallery").setInputFiles("site/media/musterbon.png");
  await page.waitForURL("https://survey3.medallia.eu/**", { timeout: 60000 });
  const handoff = new URLSearchParams(new URL(page.url()).hash.slice(1));
  expect(handoff.get("restaurant")).toBe("04217");
  expect(handoff.get("method")).toBe("1");
  expect(handoff.get("advance")).toBe("1");
  const profile = JSON.parse(
    Buffer.from(
      handoff.get("p").replace(/-/g, "+").replace(/_/g, "/"),
      "base64",
    ).toString("utf8"),
  );
  expect(profile.ratings.speed).toBe(2);
  expect(profile.products).toEqual(["Big King"]);
  expect(profile.comment).toBe("Team war top.");
  expect(profile.mode).toBe("profil");
});

test("wechselt mit einem Klick auf Zufallsantworten", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Zufällig" }).click();
  await expect(page.locator("#profile-mode")).toContainText("Zufallsantworten");
  await page.getByRole("checkbox", { name: /Automatisch/ }).uncheck();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: /Nur Besuchsdaten/ }),
  ).not.toBeChecked();
});
