import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { destinations } from "../src/config/navigation";

for (const [label, width, height] of [
  ["mobile", 390, 844],
  ["tablet", 768, 1024],
  ["desktop", 1440, 900],
] as const) {
  test(`${label} component library layout and navigation`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const firebaseRequests: string[] = [];
    page.on("request", (request) => {
      if (/firebase|googleapis|:(8080|9099|5001)(\/|$)/i.test(request.url()))
        firebaseRequests.push(request.url());
    });
    await page.goto("/preview/components");
    await expect(
      page.getByRole("heading", { name: "Component library" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    if (width < 1024) {
      const trigger = page.getByRole("button", { name: "Open navigation" });
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("dialog", { name: "Workspace navigation" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.click();
    }
    await nav.getByRole("link", { name: "Academic periods" }).click();
    await expect(
      page.getByRole("heading", { name: "Administrator sign-in" }),
    ).toBeVisible();
    expect(firebaseRequests).toEqual([]);
  });
}

test("sign-in, recovery and public 404 are accessible", async ({ page }) => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeEnabled();
  expect(
    (await new AxeBuilder({ page }).withTags(tags).analyze()).violations,
  ).toEqual([]);
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Reset your password" }),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(tags).analyze()).violations,
  ).toEqual([]);
  const response = await page.goto("/invalid/management/route");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});

test("direct navigation to all administrator routes redirects before returning administrative content", async ({
  request,
}) => {
  for (const { slug } of destinations) {
    const response = await request.get(`/${slug}`, { maxRedirects: 0 });
    expect(response.status(), slug).toBe(307);
    expect(response.headers().location).toBe("/login");
  }
});
