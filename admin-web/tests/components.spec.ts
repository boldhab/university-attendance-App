import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.goto("/preview/components");
  await expect(
    page.getByRole("heading", { name: "Component library" }),
  ).toBeVisible();
});

test("table sorts, searches, filters, paginates and exposes an accessible row menu", async ({
  page,
}) => {
  const table = page.getByRole("table", { name: "preview entries" });
  await expect(table.getByRole("row")).toHaveCount(3);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(table.getByText("Workshop outline")).toBeVisible();
  await table.getByRole("button", { name: "Label" }).click();
  await table.getByRole("button", { name: "Label" }).click();
  await expect(
    table.getByRole("columnheader", { name: "Label" }),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("row").nth(1)).toContainText("Workshop outline");
  await page.getByRole("combobox", { name: "Category" }).selectOption("Review");
  await expect(table.getByRole("row")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Actions for Room setup" })
    .press("Enter");
  await page.getByRole("menuitem", { name: "Show sample label" }).click();
  await expect(page.getByText("Room setup", { exact: true })).toHaveCount(2);
  await page
    .getByRole("searchbox", { name: "Search preview entries" })
    .fill("missing");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
});

test("table loading, empty and error states recover with retry", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Loading table" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Loading preview entries",
  );
  await page.getByRole("button", { name: "Empty table" }).click();
  await expect(
    page.getByText("There are no records to display."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Table error" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Unable to load results" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("form reports validation errors, focuses the invalid field, and reports success and failure", async ({
  page,
}) => {
  await page.getByRole("tab", { name: "Form controls" }).click();
  const submit = page.getByRole("button", { name: "Validate entry" });
  const label = page.getByRole("textbox", { name: "Label", exact: true });
  await submit.click();
  await expect(label).toBeFocused();
  await expect(label).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a label.")).toBeVisible();
  await expect(
    page.getByText("Confirm this is a preview entry.", { exact: true }),
  ).toBeVisible();
  await label.fill("Synthetic label");
  await page.getByRole("combobox", { name: "Category" }).selectOption("draft");
  const confirmation = page.getByRole("checkbox", {
    name: "Confirm this is a preview entry",
  });
  await submit.click();
  await expect(confirmation).toBeFocused();
  await confirmation.check();
  await submit.click();
  await expect(
    page.getByRole("button", { name: "Submitting…" }),
  ).toBeDisabled();
  await expect(page.getByRole("status")).toContainText(
    "Preview entry validated.",
  );
  await page
    .getByRole("checkbox", { name: "Simulate a submission error" })
    .check();
  await submit.click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "The request could not be completed." }),
  ).toBeVisible();
});

test("dialogs are keyboard reachable, restore focus, and confirm through explicit action", async ({
  page,
}) => {
  await page.getByRole("tab", { name: "Dialogs and feedback" }).click();
  const open = page.getByRole("button", { name: "Open dialog" });
  await open.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Preview dialog" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.getByRole("button", { name: "Open confirmation" }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(
    confirmation.getByRole("button", { name: "Cancel" }),
  ).toBeFocused();
  await confirmation.getByRole("button", { name: "Discard sample" }).click();
  await expect(page.getByText("Sample discarded")).toBeVisible();
});

test("table and form pass automated accessibility checks at a narrow width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(
    (await new AxeBuilder({ page }).withTags(tags).analyze()).violations,
  ).toEqual([]);
  await page.getByRole("tab", { name: "Form controls" }).click();
  expect(
    (await new AxeBuilder({ page }).withTags(tags).analyze()).violations,
  ).toEqual([]);
});
