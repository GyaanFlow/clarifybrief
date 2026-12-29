import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const step = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
const drafts = (page: Page) => page.getByRole("link", { name: "Drafts", exact: true }).click();
const box = (page: Page) => page.getByLabel("Your client's message");
const saved = (page: Page) => page.getByRole("list", { name: "Saved drafts" }).getByRole("listitem");

async function analyse(page: Page) {
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
}

test.beforeEach(({ page }) => { page.on("dialog", (d) => d.accept()); });

test("a second client can be checked while the first one is still answering", async ({ page }) => {
  await page.goto("/");
  await analyse(page);
  await step(page, "Questions");
  await page.getByRole("button", { name: /^Copy .*question/ }).first().click();
  await step(page, "Reply");
  await page.getByLabel("Your client's reply").fill("Budget is $900. Please finish by 5 April instead.");
  await drafts(page);
  await page.getByLabel("Name").fill("Bakery");
  await expect(page.getByText(/waiting for the reply/)).toBeVisible();
  await page.getByRole("button", { name: "Save and start a new draft" }).click();
  await expect(box(page)).toHaveValue("");
  await box(page).fill("Second client: we need a logo");
  await page.reload();
  await expect(box(page)).toHaveValue("Second client: we need a logo");

  // Back to the first client. Its reply, questions and name are as they were.
  await drafts(page);
  await expect(saved(page)).toHaveCount(1);
  await expect(saved(page)).toContainText("waiting for the reply");
  await page.getByRole("button", { name: "Open: Bakery" }).click();
  await expect(page.getByLabel("Your client's reply")).toHaveValue(/Budget is \$900/);
  await page.getByRole("button", { name: "Find changes" }).click();
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await drafts(page);
  await expect(page.getByLabel("Name")).toHaveValue("Bakery");
  await page.getByRole("button", { name: "Open: Second client: we need a logo" }).click();
  await expect(box(page)).toHaveValue("Second client: we need a logo");

  // Work on an open draft is saved without another click, and a reload changes nothing.
  await drafts(page);
  await page.getByRole("button", { name: "Open: Bakery" }).click();
  await page.reload();
  await step(page, "Brief");
  await expect(page.locator("main")).toContainText("$900");
});

test("deleting a draft leaves the others alone", async ({ page }) => {
  await page.goto("/");
  for (const text of ["First client", "Second client", "Third client"]) {
    await box(page).fill(text);
    await drafts(page);
    await page.getByRole("button", { name: "Save and start a new draft" }).click();
  }
  await drafts(page);
  await expect(saved(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Delete: Second client" }).click();
  await expect(saved(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Open: First client" }).click();
  await drafts(page);
  await page.getByRole("button", { name: "Delete this draft" }).click();
  await expect(saved(page)).toHaveCount(1);
  await page.reload();
  await expect(saved(page)).toHaveCount(1);
  await expect(saved(page)).toContainText("Third client");
});

test("a draft from before this version is still there, and damaged entries are skipped", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("clarifybrief-draft-1", JSON.stringify({ text: "An older draft", step: "Paste" }));
    localStorage.setItem("clarifybrief-project-1-x", "{broken");
    localStorage.setItem("clarifybrief-project-1-y", JSON.stringify({ at: "2026-12-29", draft: { text: "x", points: null } }));
  });
  await page.reload();
  await expect(box(page)).toHaveValue("An older draft");
  await drafts(page);
  await expect(page.getByText("No other drafts yet.")).toBeVisible();
  await page.getByRole("button", { name: "Save and start a new draft" }).click();
  await drafts(page);
  await expect(saved(page)).toHaveCount(1);
});

test("nothing is lost when the browser cannot save", async ({ page }) => {
  await page.goto("/");
  await box(page).fill("Keep me");
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await drafts(page);
  await page.getByRole("button", { name: "Save and start a new draft" }).click();
  await expect(page.getByRole("alert")).toContainText("could not save this draft");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(box(page)).toHaveValue("Keep me");
});

test("the saved example never touches the drafts, and a draft cannot change while the AI works", async ({ page }) => {
  await page.goto("/");
  await box(page).fill("My own text");
  await page.getByRole("button", { name: "See a finished example" }).click();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("navigation", { name: "About ClarifyBrief", exact: true }).getByRole("link", { name: /^Your drafts/ }).click();
  await expect(page.getByLabel("Name")).toHaveAttribute("placeholder", "My own text");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(box(page)).toHaveValue("My own text");

  let answer = () => {};
  const wait = new Promise<void>((done) => { answer = done; });
  await page.route("**/analyze", async (route) => { await wait; await route.continue(); });
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await drafts(page);
  await expect(page.getByRole("button", { name: "Save and start a new draft" })).toBeDisabled();
  answer();
  await expect(page.getByRole("button", { name: "Save and start a new draft" })).toBeEnabled();
});
