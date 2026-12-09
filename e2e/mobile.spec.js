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
  await page.getByRole("button", { name: "Mit Musterbon testen" }).click();
  await expect(page.getByLabel("Restaurantnummer")).toHaveValue("04217", {
    timeout: 60000,
  });
  await expect(page.getByLabel("Besuchsdatum")).toHaveValue("2025-12-08");
  await expect(page.getByLabel("Uhrzeit")).toHaveValue("12:48");
  await expect(page.getByLabel("Bestellweg")).toHaveValue("1");
  await expect(
    page.getByRole("button", { name: "BK-Umfrage öffnen" }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "So geht’s" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();
  await page.goto("/#code=TEST-01234");
  await expect(page.locator("#code")).toHaveText("TEST-01234");
  expect(external).toEqual([]);
});
