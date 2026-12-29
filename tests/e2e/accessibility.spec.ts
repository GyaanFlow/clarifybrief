import AxeBuilder from "../../frontend/node_modules/@axe-core/playwright/dist/index.mjs";
import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

/** Finds problems that a program can prove. A person must still check the rest. */
async function check(page: Page, where: string) {
  // A tall window, so that the bar at the bottom of a phone never covers a button only because of where the page is scrolled.
  const { width } = page.viewportSize()!;
  await page.setViewportSize({ width, height: 100 + (await page.evaluate(() => document.documentElement.scrollHeight)) });
  // A colour that is still changing would be measured halfway.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), where).toEqual([]);
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" })); // Colours are measured after any fade.

test("every step passes the automatic WCAG 2.2 AA check", async ({ page }) => {
  await page.goto("/");
  await check(page, "Paste");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("button", { name: /Deadline: by 20 March/ }).click();
  await check(page, "Review");
  const step = (name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
  await step("Brief");
  await check(page, "Brief");
  await step("Questions");
  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  await page.getByRole("button", { name: "Run it again" }).waitFor();
  await page.getByRole("button", { name: "Add your own question" }).click();
  await check(page, "Questions");
  await step("Reply");
  await page.getByLabel("Your client's reply").fill("Budget is $900. Please finish by 5 April instead.");
  await page.getByRole("button", { name: "Find changes" }).click();
  await page.getByRole("button", { name: "Accept: Budget: $900" }).waitFor();
  await check(page, "Reply");
  await page.getByRole("button", { name: "A later request" }).click();
  await page.getByLabel("Your client's later message").fill("Please add online ordering, make it live by 10 March and keep the contact form.");
  await page.getByRole("button", { name: "Compare with the brief" }).click();
  await page.getByRole("button", { name: "Copy change request" }).waitFor();
  await check(page, "Scope Guard");
  await step("Paste");
  await page.getByLabel("Your client's message").fill("Priya: We need a site\nMe: Which pages?\nPriya: Home and contact");
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("button", { name: "Check this conversation" }).waitFor();
  await check(page, "Who is who");
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByRole("button", { name: "Save and start a new draft" }).click();
  await page.getByLabel("Your client's message").fill("Another client");
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByRole("list", { name: "Saved drafts" }).waitFor();
  await check(page, "Your drafts");
});

test("the menu pages pass the automatic WCAG 2.2 AA check", async ({ page }) => {
  for (const name of ["how", "team", "privacy", "nowhere"]) {
    await page.goto(`/#/${name}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await check(page, name);
  }
});
