import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const BANNER = /Saved example, recorded on \d+ \w+ \d{4}\. The AI is not running now\./;
const step = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }) : null;

test("the saved example works from Paste to Reply with the backend switched off", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Your client's message");
  await box.fill("My own unfinished message");
  const calls: string[] = [];
  await page.route(/\/(health|analyze|builder-test|reply)$/, (route) => { calls.push(route.request().url()); return route.abort(); });

  await page.getByRole("button", { name: "See a finished example" }).click();
  await expect(page.getByText(BANNER)).toBeVisible();
  await page.getByRole("button", { name: /Menu page/ }).last().click();
  await expect(page.getByText("Why it is Confirmed")).toBeVisible();
  await shot(page, "7-example");

  await step(page, "Paste");
  await expect(box).not.toBeEditable();
  await page.getByRole("button", { name: "Check this message" }).click();
  await step(page, "Questions");
  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  await expect(page.getByText("These are examples, not the client's words.")).toBeVisible();
  await step(page, "Reply");
  await expect(page.getByLabel("Your client's reply")).not.toBeEditable();
  await page.getByRole("button", { name: "Find changes" }).click();
  await expect(page.getByText("This is different from what the client said before.")).toBeVisible();
  await page.getByRole("button", { name: /^Accept: Budget/ }).click();
  await step(page, "Brief");
  await expect(page.getByText(BANNER)).toBeVisible();
  await expect(page.locator("#main").getByRole("paragraph").filter({ hasText: "“Rs 60,000”" })).toBeVisible();
  expect(calls).toEqual([]);

  await page.getByRole("button", { name: "Close the example" }).click();
  await expect(box).toHaveValue("My own unfinished message");
  await expect(page.getByText(BANNER)).toHaveCount(0);
  await page.reload();
  await expect(box).toHaveValue("My own unfinished message");
});

test("the example is offered when the AI fails, and keeps a finished draft", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Your client's message");
  await box.fill("BROKEN: we need a modern bakery site");
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("alert").getByRole("button", { name: "See a finished example" }).click();
  await expect(page.getByText(BANNER)).toBeVisible();
  // A reload also returns to the visitor's own draft.
  await page.reload();
  await expect(box).toHaveValue(/BROKEN/);

  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByText("suggestion rejected: no matching words")).toBeVisible();
  await step(page, "Paste");
  await page.getByRole("button", { name: "See a finished example" }).click();
  await page.getByRole("button", { name: "Close the example" }).click();
  await step(page, "Review");
  await expect(page.getByText("suggestion rejected: no matching words")).toBeVisible();
});
