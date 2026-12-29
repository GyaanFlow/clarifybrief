// What goes wrong on an ordinary working day: reloads, second thoughts, slow networks, two tabs and two replies.
import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const step = (page: Page, name: string) => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name }).click();
const box = (page: Page) => page.getByLabel("Your client's message");
const check = (page: Page) => page.getByRole("button", { name: "Check this message" }).click();
const reviewed = (page: Page) => expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
// Windows gives copied lines back with \r\n.
const clipboard = (page: Page) => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"));
const changes = (page: Page) => page.getByRole("list", { name: "Suggested changes" }).getByRole("listitem");

async function analyse(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await check(page);
  await reviewed(page);
}

test("checking a message again keeps the changed brief", async ({ page }) => {
  await analyse(page);
  await step(page, "Paste");
  await check(page);
  await reviewed(page);
  await expect(page.getByText("This is a new brief.")).toHaveCount(0); // Nothing was changed, so there is nothing to keep.
  await step(page, "Brief");
  await page.getByLabel("Add to Agreed details").fill("Two rounds of changes");
  await page.keyboard.press("Enter");
  await step(page, "Paste");
  await box(page).fill(`${await box(page).inputValue()} Thanks!`);
  await check(page);
  await expect(page.getByText("This is a new brief.")).toBeVisible();
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByRole("button", { name: /^Open: .*\(before new check\)/ }).click();
  await step(page, "Brief");
  await expect(page.getByText("Two rounds of changes", { exact: true })).toBeVisible();
  await step(page, "Paste");
  await expect(box(page)).not.toHaveValue(/Thanks!/);
});

test("the client's answers survive a reload, and can be deleted", async ({ page, context }) => {
  await analyse(page);
  await step(page, "Questions");
  await page.getByRole("button", { name: "Copy answer link" }).click();
  const link = await clipboard(page);
  const client = await context.newPage();
  client.on("dialog", (d) => d.accept());
  await client.goto(link);
  const first = client.getByLabel("Your answer to question 1");
  await first.fill("About 900 dollars");
  await client.getByRole("radio").first().check();
  await client.reload();
  await expect(first).toHaveValue("About 900 dollars");
  await expect(client.getByRole("radio").first()).toBeChecked();
  await expect(client.getByText(/^2 of \d+ answered$/)).toBeVisible();
  await client.getByRole("button", { name: "Delete my answers" }).click();
  await client.reload();
  await expect(first).toHaveValue("");
  await client.goto("about:blank");
  await client.goto(`${link}.`); // Some chat apps add the full stop after a link.
  await expect(first).toBeVisible();
});

test("a reply can answer an earlier list of questions", async ({ page }) => {
  await analyse(page);
  await step(page, "Questions");
  const copy = page.getByRole("button", { name: /^Copy \d+ question/ });
  await copy.click();
  await expect(page.getByText("✓ Copied")).toBeVisible();
  const first = (await clipboard(page)).match(/1\. (.+)/)![1];
  await page.getByRole("button", { name: `Remove question: ${first}` }).click();
  await expect(copy).toBeVisible();
  await copy.click();
  await expect.poll(() => clipboard(page)).not.toContain(first);
  await step(page, "Reply");
  await page.getByLabel("Which questions did your client answer?").selectOption("0");
  await page.getByLabel("Your client's reply").fill("1. Budget is $900");
  const sent = page.waitForRequest("**/reply");
  await page.getByRole("button", { name: "Find changes" }).click();
  expect((await sent).postDataJSON().questions[0].text).toBe(first);
});

test("a second reply keeps the changes that still wait, and a decision can be undone", async ({ page }) => {
  await analyse(page);
  await step(page, "Reply");
  const reply = page.getByLabel("Your client's reply");
  const find = page.getByRole("button", { name: "Find changes" });
  await reply.fill("Budget is $900. by 5 April");
  await find.click();
  await expect(changes(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Reject: Budget: $900" }).click();
  await expect(changes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(changes(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await step(page, "Brief");
  await expect(page.getByText("What the client's replies changed")).toHaveCount(0);
  await step(page, "Reply");
  await expect(changes(page)).toHaveCount(2);
  await find.click(); // The same reply again does not show everything twice.
  await expect(changes(page)).toHaveCount(2);
  await page.route("**/reply", (r) => r.fulfill({ json: { proposals: [], rejected: 0, meaning_checked: true, ai_calls: [] } }));
  await reply.fill("Thanks, talk soon!");
  await find.click();
  await expect(find).toBeEnabled();
  await expect(changes(page)).toHaveCount(2);
});

test("a stalled check can be cancelled, and ends by itself", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.route("**/analyze", () => {}); // Never answers.
  await box(page).fill("We need a website for our bakery");
  await check(page);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(box(page)).toHaveValue("We need a website for our bakery");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await check(page);
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await page.clock.runFor(121_000);
  await expect(page.getByRole("alert")).toContainText("we stopped waiting");
  await page.unroute("**/analyze");
  await page.getByRole("button", { name: "Try again" }).click();
  await reviewed(page);
});

test("Back goes to the last step, and out of the example", async ({ page }) => {
  await analyse(page);
  await step(page, "Brief");
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your drafts", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Project brief" })).toBeVisible();
  await page.goBack();
  await reviewed(page);
  await page.goBack();
  await expect(box(page)).toBeVisible();
  await page.goForward();
  await reviewed(page);
  await page.goBack();
  await page.getByRole("button", { name: "See a finished example" }).click();
  await step(page, "Questions");
  await page.goBack();
  await expect(page.getByText(/^Saved example, recorded/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/^Saved example, recorded/)).toHaveCount(0);
  await expect(box(page)).toHaveValue(/bakery/);
});

test("half-typed work stays when another step is opened", async ({ page }) => {
  await analyse(page);
  await step(page, "Brief");
  await page.getByLabel("Add to Agreed details").fill("half a line");
  await page.getByRole("button", { name: "Edit: Menu page" }).click();
  await page.getByLabel("Edit: Menu page").fill("Menu page with pri");
  await step(page, "Questions");
  await page.getByRole("button", { name: "Add your own question" }).click();
  await page.getByLabel("Question", { exact: true }).fill("Do you have a lo");
  await page.reload();
  await expect(page.locator("form textarea").first()).toHaveValue("Do you have a lo");
  await page.getByRole("button", { name: "Cancel" }).click();
  await step(page, "Brief");
  await expect(page.getByLabel("Add to Agreed details")).toHaveValue("half a line");
  await expect(page.getByLabel("Edit: Menu page")).toHaveValue("Menu page with pri");
  await step(page, "Questions");
  await expect(page.getByRole("button", { name: "Add your own question" })).toBeVisible();
});

test("two tabs do not overwrite each other", async ({ page, context }) => {
  await page.goto("/");
  await box(page).fill("First client");
  const other = await context.newPage();
  await other.goto("/");
  await box(other).fill("Second client");
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).join())).toContain("First client");
  await box(page).fill("First client, more");
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open: Second client" })).toBeVisible();
  // The same draft in two tabs: the change arrives, and each tab stays on its own step.
  await analyse(page);
  await other.goto("/");
  await step(other, "Brief");
  await other.getByLabel("Add to Agreed details").fill("From the other tab");
  await other.keyboard.press("Enter");
  await reviewed(page);
  await expect(page.getByText("From the other tab")).toBeVisible();
});

test("a sample can give the visitor's text back, and a browser that cannot save says so", async ({ page }) => {
  await page.goto("/");
  await box(page).fill("My real message");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "One vague line" }).click();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(box(page)).toHaveValue("My real message");
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await box(page).fill("My real message, longer");
  await expect(page.getByText("Your browser is not saving this draft.")).toBeVisible();
});

test("the message to confirm speaks to the client, and the Word file carries the name", async ({ page }) => {
  await analyse(page);
  await step(page, "Brief");
  await page.getByLabel("Add to From the client").fill("Client portal texts");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Copy message to confirm" }).click();
  await expect.poll(() => clipboard(page)).toContain("From you:\n- You send the photos\n- Client portal texts");
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByLabel("Name").fill("Asha / Bakery");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveTitle("Brief, Asha / Bakery: ClarifyBrief");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Word file" }).click()]);
  expect(file.suggestedFilename()).toBe("Asha-Bakery-brief.docx");
});

test("an app has screens to settle, and a used-up day is explained", async ({ page }) => {
  await page.goto("/");
  await page.route("**/analyze", (r) => r.fulfill({ status: 429, json: { error: { code: "too_many_today", message: "You have used today's checks. Please come back tomorrow.", request_id: "x", retryable: false, vague_words: [] } } }));
  await box(page).fill("We need an app and a website for our bakery");
  await check(page);
  await expect(page.getByRole("alert")).toContainText("come back tomorrow");
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(box(page)).toHaveValue(/our bakery/);
  await page.unroute("**/analyze");
  await page.route("**/analyze", async (route) => {
    const found = await (await route.fetch()).json();
    const points = found.points.filter((p: { category: string }) => p.category !== "pages");
    await route.fulfill({ json: { ...found, points: [...points, { id: "missing-pages", category: "pages", kind: "detail", statement: "Which screens are needed", quote: null, spans: [], label: "missing", source: "request", reason: null }] } });
  });
  await check(page);
  await reviewed(page);
  await step(page, "Brief");
  await expect(page.getByText("Screens: to be confirmed")).toBeVisible();
  await page.getByRole("button", { name: "Copy message to confirm" }).click();
  await expect.poll(() => clipboard(page)).toContain("\n- Screens");
  const ready = page.getByRole("region", { name: "Ready to start?" });
  await expect(ready).toContainText("Screens: still open");
  await page.getByRole("button", { name: "Fill in: Which screens are needed" }).click();
  await page.getByLabel("Edit: Which screens are needed").fill("Home and orders");
  await page.keyboard.press("Enter");
  await expect(ready).toContainText("Screens: clear");
  await expect(ready).not.toContainText("Pages");
});
