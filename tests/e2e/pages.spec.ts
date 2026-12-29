import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const menu = async (page: Page, name: RegExp) => {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("navigation", { name: "About ClarifyBrief", exact: true }).getByRole("link", { name }).click();
};
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

test("the menu opens each page, and the draft is still there afterwards", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
  for (const [name, title] of [[/^Your drafts/, "Your drafts"], [/^How it works/, "How ClarifyBrief works"], [/^Team/, "The team"], [/^Privacy/, "Privacy"]] as const) {
    await menu(page, name);
    await expect(heading(page, title)).toBeVisible();
    await expect(page.getByRole("link", { name: /^Report a problem/ })).toBeHidden();
    await expect(page).toHaveTitle(/: ClarifyBrief$/);
    await expect(page.locator("[aria-current=step]")).toHaveCount(0);
  }
  await page.goBack();
  await expect(heading(page, "The team")).toBeVisible();
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
});

test("the team page names everyone, and only links to known addresses", async ({ page }) => {
  await page.goto("/#/team");
  for (const name of ["Akram Saifi", "Gaurav Tomar", "Riyanshi Tomar", "Vineet Kamal"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  const links = await page.locator("main a").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  for (const link of links) expect(link).toMatch(/^https:\/\/(github\.com\/GyaanFlow|www\.linkedin\.com\/in\/gaurav-tomar-630b2a316$)/);
  await expect(page.getByText("Responsible for")).toHaveCount(4);
});

test("every link to a document leads to a file that exists", async ({ page }) => {
  const files: string[] = [];
  for (const name of ["how", "team", "privacy"]) {
    await page.goto(`/#/${name}`);
    await expect(page.locator("#page-title")).toBeVisible();
    files.push(...(await page.locator("a").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))).flatMap((l) => /\/blob\/main\/([^#]+)/.exec(l)?.[1] ?? []));
  }
  expect(files.length).toBeGreaterThan(8);
  for (const file of files) expect(existsSync(join(__dirname, "../..", file)), file).toBe(true);
});

test("a page can be read while the AI works, and the review waits", async ({ page }) => {
  let answer = () => {};
  const wait = new Promise<void>((done) => { answer = done; });
  await page.route("**/analyze", async (route) => { await wait; await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await menu(page, /^How it works/);
  answer();
  await expect(page.getByRole("button", { name: "Review" })).toBeEnabled();
  await expect(heading(page, "How ClarifyBrief works")).toBeVisible();
  await page.getByRole("button", { name: "Go to the app" }).click();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
});

test("the example opens from How it works, and Escape closes the menu", async ({ page }) => {
  await page.goto("/#/how");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: /^Report a problem/ })).toBeHidden();
  await page.getByText("What is the Builder Test?").click();
  await expect(page.getByText("each difference becomes a question")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "See a finished example" }).click();
  await expect(page.getByText(/^Saved example, recorded on/)).toBeVisible();
});

test("wrong addresses get a page that leads back", async ({ page }) => {
  await page.goto("/#/nothing-here");
  await expect(heading(page, "This page does not exist")).toBeVisible();
  await page.getByRole("button", { name: "Go to the app" }).click();
  await expect(page.getByLabel("Your client's message")).toBeVisible();
  const response = await page.goto("/nothing-here");
  expect(response!.status()).toBe(404);
  await page.getByRole("link", { name: "Open ClarifyBrief" }).click();
  await expect(page.getByLabel("Your client's message")).toBeVisible();
});

test("a damaged draft shows a way out instead of an empty page", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("clarifybrief-draft-1", JSON.stringify({ text: "x", points: null })));
  await page.reload();
  await expect(heading(page, "Something broke on this page")).toBeVisible();
  await page.getByRole("button", { name: "Delete the draft and start again" }).click();
  await expect(page.getByLabel("Your client's message")).toHaveValue("");
});

for (const [width, height] of [[320, 568], [400, 800], [640, 900], [768, 1024], [1280, 800]]) {
  test(`pages and menu fit a screen of ${width} by ${height}`, async ({ page }) => {
    test.skip(test.info().project.name === "phone", "The size is set here, so one run is enough.");
    await page.setViewportSize({ width, height });
    for (const name of ["drafts", "how", "team", "privacy", "lost"]) {
      await page.goto(`/#/${name}`);
      await expect(page.locator("#page-title")).toBeVisible();
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(tooWide, name).toBeLessThanOrEqual(0);
    }
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const box = (await page.locator("#menu").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });
}
