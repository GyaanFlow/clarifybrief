import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const CHAT = `[10:02, 05/01/2027] Priya: Hi! We need a website for our bakery
with a menu page. Budget is Rs 40,000.
[10:05, 05/01/2027] Gaurav: I can add online ordering. Do you want a blog?
[10:06, 05/01/2027] Priya: No
[18:30, 06/01/2027] Priya: Rs 60,000 is fine too`;
const step = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
const shot = async (page: Page, name: string) =>
  process.env.SHOTS && (await page.waitForTimeout(1500), page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }));
const problems = new WeakMap<Page, string[]>();

test.beforeEach(({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("503") && !m.text().includes("422") && list.push(m.text()));
});
test.afterEach(async ({ page }) => {
  expect(problems.get(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("only the client's side of a pasted chat is proof", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Your client's message");
  await box.fill(CHAT);
  await page.getByRole("button", { name: "Check this message" }).click();
  const me = page.getByRole("checkbox", { name: /Gaurav/ });
  await expect(me).toBeVisible();
  // A fieldset is as wide as its longest line unless told otherwise, which made a phone scroll sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await shot(page, "9-who-is-who");
  const go = page.getByRole("button", { name: "Check this conversation" });
  await page.getByRole("checkbox", { name: /Priya/ }).check();
  await me.check();
  await expect(go, "someone must be the client").toBeDisabled();
  await page.getByRole("checkbox", { name: /Priya/ }).uncheck();
  await go.click();
  await expect(page.getByRole("heading", { name: "Conversation" })).toBeVisible();
  await expect(page.getByText("You are Gaurav. Only the client's words can be proof.")).toBeVisible();
  await expect(page.getByText("Online ordering", { exact: true })).toHaveCount(0);
  await expect(page.locator("main li").filter({ hasText: "No blog" })).toContainText("in answer to: Do you want a blog?");
  const budget = page.locator("main li").filter({ hasText: "Budget: Rs 60,000" });
  await expect(budget).toContainText("Priya, 18:30, 06/01/2027");
  await expect(budget).toContainText("Earlier: “Budget is Rs 40,000”");
  await expect(page.getByText("“Budget is Rs 40,000”", { exact: true }), "an old value is not offered again").toHaveCount(0);
  await shot(page, "9-conversation");

  // The choice is kept for the later steps, also after a reload.
  await page.reload();
  await step(page, "Questions");
  const request = page.waitForRequest("**/builder-test");
  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  expect((await request).postDataJSON().me).toEqual(["Gaurav"]);
  await expect(page.getByRole("button", { name: "Run it again" })).toBeVisible();
});

test("the visitor can say that it is one message, and new text asks again", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Your client's message");
  await box.fill(CHAT);
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("button", { name: "It is one message" })).toBeVisible();
  await box.fill(`${CHAT} for our bakery`);
  await expect(page.getByRole("button", { name: "It is one message" })).toHaveCount(0);
  await page.getByRole("button", { name: "Check this message" }).click();
  const request = page.waitForRequest("**/analyze");
  await page.getByRole("button", { name: "It is one message" }).click();
  expect((await request).postDataJSON().me).toBeNull();
  await expect(page.getByRole("heading", { name: "Client's message" })).toBeVisible();
});

test("a message with several lines goes straight to the review", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your client's message").fill("Hi,\nwe need a modern website for our bakery by 20 March.\nThanks");
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
});

test("Scope Guard shows what is extra, and writes the change request", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("heading", { name: "What we found" }).waitFor();
  await step(page, "Reply");
  await page.getByRole("button", { name: "A later request" }).click();
  await page.getByLabel("Your client's later message").fill("Please add online ordering, make it live by 10 March and keep the contact form. Thanks!");
  await page.getByRole("button", { name: "Compare with the brief" }).click();
  await expect(page.getByText("2 of 3 requests are new, different or not clearly included.")).toBeVisible();
  const requests = page.getByRole("list", { name: "Requests" }).getByRole("listitem");
  await expect(requests.nth(0)).toContainText("Different");
  await expect(requests.nth(0)).toContainText("by 20 March");
  await expect(requests.nth(1)).toContainText("New");
  await expect(requests.nth(2)).toContainText("In the brief");
  await page.getByLabel("Extra cost").fill("Rs 8,000");
  await shot(page, "9-scope-guard");
  await page.getByRole("button", { name: "Copy change request" }).click();
  const text = await page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"));
  expect(text).toContain("Already included:\n- Contact form");
  expect(text).toContain("New, not in our brief yet:\n- Online ordering");
  expect(text).toContain("- Live by 10 March (our brief says: Deadline: by 20 March)");
  expect(text).toContain("Extra cost: Rs 8,000\nEffect on the date: to be confirmed");

  await page.getByRole("button", { name: "Client agreed: add to brief: Live by 10 March" }).click();
  await page.getByRole("button", { name: "Leave out: Online ordering" }).click();
  await expect(page.getByText("Left out of the brief")).toBeVisible();
  await page.getByRole("button", { name: "Open the brief" }).click();
  const brief = page.locator("main");
  await expect(brief.getByText("Live by 10 March", { exact: true }).first()).toBeVisible();
  await expect(brief.getByRole("button", { name: "Edit: Deadline: by 20 March" })).toHaveCount(0);
  await expect(brief.getByRole("button", { name: "Edit: Online ordering" })).toHaveCount(0);
});

test("Scope Guard keeps the text after a failure, and is honest in the saved example", async ({ page }) => {
  await page.route("**/scope", (route) => route.fulfill({ status: 503, json: { error: { message: "The AI service is busy.", retryable: true, request_id: "x" } } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("heading", { name: "What we found" }).waitFor();
  await step(page, "Reply");
  await page.getByRole("button", { name: "A later request" }).click();
  await page.getByRole("button", { name: "Use an invented message" }).click();
  await page.getByRole("button", { name: "Compare with the brief" }).click();
  await expect(page.getByRole("alert")).toContainText("The AI service is busy.");
  await expect(page.getByLabel("Your client's later message")).toHaveValue(/online ordering/);
  page.on("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByRole("button", { name: "Delete this draft" }).click();
  await page.getByRole("button", { name: "Paste a message" }).click();
  await page.getByRole("button", { name: "See a finished example" }).click();
  await step(page, "Reply");
  await page.getByRole("button", { name: "A later request" }).click();
  await expect(page.getByText("The saved example has no later message.")).toBeVisible();
});
