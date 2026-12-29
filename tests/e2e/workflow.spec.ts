import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

async function analyse(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "What your client said, and did not say" })).toBeVisible();
}
const step = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name }).click();
const clipboard = (page: Page) =>
  page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n")); // Windows changes line ends.
const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }) : null;

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("503") && problems.push(m.text()));
  test.info().annotations.push({ type: "problems", description: "" });
  (page as Page & { problems?: string[] }).problems = problems;
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { problems?: string[] }).problems).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "the page must not scroll sideways").toBeLessThanOrEqual(0);
});

test("paste, review, edit and copy", async ({ page }) => {
  await page.goto("/");
  await shot(page, "1-paste");
  await analyse(page);
  await expect(page.getByText("suggestion rejected: no matching words")).toBeVisible();
  await expect(page.getByText("Hosted on AWS")).toHaveCount(0);
  const deadline = page.getByRole("button", { name: /Deadline: by 20 March/ });
  await deadline.click();
  await expect(page.getByRole("button", { name: "by 20 March", exact: true })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "2-review");

  await step(page, "Brief");
  await page.getByRole("button", { name: "Edit: Menu page" }).click();
  await page.getByRole("textbox", { name: "Edit: Menu page" }).fill("Menu page with prices");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Menu page with prices" })).toContainText("Added by you");
  await page.getByRole("checkbox", { name: "Done: Contact form" }).check();
  await shot(page, "3-brief");
  await page.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByRole("button", { name: "✓ Copied" })).toBeVisible();
  const brief = await clipboard(page);
  expect(brief).toContain("- Menu page with prices (added by us)");
  expect(brief).toContain("NOT INCLUDED\n- No blog (you wrote “No blog”)");
  expect(brief).toContain("- Deadline: by 20 March (you wrote “by 20 March”)");
  expect(brief).toContain("Budget: to be confirmed");
  await page.getByRole("button", { name: "Copy checklist" }).click();
  await expect.poll(() => clipboard(page)).toContain("[x] Contact form");
});

test("questions, Builder Test and Reply Loop", async ({ page }) => {
  await analyse(page);
  await step(page, "Questions");
  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  // A table on wide screens, and cards on phones.
  const phone = test.info().project.name === "phone";
  const compared = (name: string) => page.getByRole(phone ? "listitem" : "row").filter({ hasText: name });
  await expect(compared("Client can edit the content")).toContainText("Ask first");
  // Extras stay out of the way, but nothing is dropped.
  await expect(compared("Online ordering")).toHaveCount(0);
  await page.getByRole("button", { name: /^Compare all \d+ items$/ }).click();
  await expect(compared("Online ordering")).toContainText("Ask later");
  const box = (await compared("Online ordering").getByText("Ask later").boundingBox())!;
  expect(box.x + box.width, "the result must not be cut off").toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(page.getByText("These are examples, not the client's words.")).toBeVisible();
  const cards = page.getByRole("button", { name: /^Remove question: / });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("clarifybrief-draft-1")!).questions.length);
  await page.getByRole("button", { name: /^Optional extras \(\d+\)$/ }).click();
  await page.getByRole("button", { name: /^More questions \(\d+\)$/ }).click();
  await expect(cards).toHaveCount(await saved());
  await page.getByRole("button", { name: "Hide optional extras" }).click();
  await page.getByRole("button", { name: "Show only the first five" }).click();
  await expect(cards).toHaveCount(5);
  await shot(page, "4-questions");
  await page.getByRole("button", { name: "Copy 5 questions" }).click();
  await expect.poll(() => clipboard(page)).toContain("5. ");

  await step(page, "Reply");
  await page.getByLabel("Your client's reply").fill("Budget is $900. Please finish by 5 April instead.");
  await page.getByRole("button", { name: "Find changes" }).click();
  await expect(page.getByText("This is different from what the client said before.")).toBeVisible();
  await shot(page, "5-reply");
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await page.getByRole("button", { name: "Reject: Deadline: 5 April" }).click();
  await page.getByRole("button", { name: "Open the brief" }).click();
  await expect(page.getByRole("paragraph").filter({ hasText: "Budget: $900" })).toBeVisible();
  await expect(page.getByText("Deadline: by 20 March", { exact: true })).toBeVisible();
  await step(page, "Questions");
  await expect(page.getByText("What budget range")).toHaveCount(0);
});

test("failures are honest and keep the text", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Your client's message");
  const go = page.getByRole("button", { name: "Check this message" });
  await expect(go).toBeDisabled();
  await box.fill("BROKEN: we need a modern bakery site");
  await go.click();
  await expect(page.getByRole("alert")).toContainText("The AI declined");
  await expect(page.getByRole("alert")).toContainText("modern");
  await expect(box).toHaveValue(/BROKEN/);
  await box.fill("Hello there");
  await go.click();
  await expect(page.getByRole("alert")).toContainText("could not find a project request");
  await box.fill("a".repeat(5001)); // Only a conversation may be longer than 5,000.
  await go.click();
  await expect(page.getByRole("alert")).toContainText("5,000");
  await expect(box).toHaveValue(/^a{5001}$/);
  // The browser itself notes the refused request (422). Nothing else may be in its log.
  const { problems = [] } = page as Page & { problems?: string[] };
  expect(problems.splice(0)).toEqual([expect.stringContaining("422")]);
  await box.fill("a".repeat(12001));
  await expect(go).toBeDisabled();
});

test("draft survives a reload, and deleting removes it", async ({ page }) => {
  await analyse(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "What your client said, and did not say" })).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Drafts", exact: true }).click();
  await page.getByRole("button", { name: "Delete this draft" }).click();
  await page.getByRole("button", { name: "Paste a message" }).click();
  await expect(page.getByLabel("Your client's message")).toHaveValue("");
  await page.reload();
  await expect(page.getByLabel("Your client's message")).toHaveValue("");
});

test("emoji do not move the highlights, and pasted code is only text", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your client's message").fill("🥐🥐 <img src=x onerror=alert(1)> We need a website for our bakery by 20 March.");
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("button", { name: "by 20 March", exact: true })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
});

test("works with a keyboard only", async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto("/");
  await page.getByLabel("Your client's message").focus();
  await page.keyboard.type("We need a website for our bakery by 20 March.");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "What your client said, and did not say" })).toBeVisible();
  await expect(page.locator("main")).toBeFocused();
});

test("a later reply still uses the question numbers the client received", async ({ page }) => {
  await analyse(page);
  await step(page, "Questions");
  await page.getByRole("button", { name: "Copy 5 questions" }).click();
  await step(page, "Reply");
  await expect(page.getByText("Questions you sent (5)")).toBeVisible();
  const reply = async (text: string) => {
    await page.getByLabel("Your client's reply").fill(text);
    const request = page.waitForRequest("**/reply");
    await page.getByRole("button", { name: "Find changes" }).click();
    return ((await request).postDataJSON().questions as { id: string }[]).map((q) => q.id);
  };
  const first = await reply("Budget is $900.");
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  expect(first).toContain("q-missing-budget");
  expect(await reply("2. Yes")).toEqual(first);
});

test("questions can be reworded and added, and the Builder Test keeps them", async ({ page }) => {
  await analyse(page);
  await step(page, "Questions");
  await page.getByRole("button", { name: "Edit question: What budget range do you have in mind?" }).click();
  await page.getByRole("textbox", { name: "Question", exact: true }).fill("What can you spend, in rupees?");
  await page.getByRole("textbox", { name: /^Answer choices/ }).fill("Up to 50,000\n\nMore than 50,000\nUp to 50,000");
  await shot(page, "4b-edit-question");
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByRole("button", { name: "Edit question: What can you spend, in rupees?" })).toBeFocused();
  await page.getByRole("button", { name: "Add your own question" }).click();
  await expect(page.getByRole("button", { name: "Save question" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Question", exact: true }).fill("Do you have a logo?");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Add your own question" })).toBeFocused();

  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  await expect(page.getByRole("button", { name: "Run it again" })).toBeVisible();
  await expect(page.getByText("What budget range")).toHaveCount(0);
  await page.getByRole("button", { name: "Copy 5 questions" }).click();
  await expect.poll(() => clipboard(page)).toContain("1. Do you have a logo?");
  expect(await clipboard(page)).toContain("What can you spend, in rupees?\n   a) Up to 50,000\n   b) More than 50,000\n\n");
});

test("undo restores a point, its tick and its question", async ({ page }) => {
  await analyse(page);
  await step(page, "Brief");
  const rows = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Remove: / }) });
  const before = await rows.allInnerTexts();
  await page.getByRole("checkbox", { name: "Done: Menu page" }).check();
  await page.getByRole("button", { name: "Remove: Menu page" }).click();
  await expect(page.getByText("Removed: Menu page").first()).toBeVisible();
  await expect(rows).toHaveCount(before.length - 1);
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove: Menu page" })).toBeFocused();
  await expect(page.getByRole("checkbox", { name: "Done: Menu page" })).toBeChecked();
  expect(await rows.allInnerTexts()).toEqual(before);

  // Removing an open point also removes its question, so undo must bring both back.
  await page.getByRole("button", { name: "Remove: How much the client can spend" }).click();
  await step(page, "Questions");
  await expect(page.getByText("What budget range")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("What budget range")).toBeVisible();

  const questions = page.getByRole("button", { name: /^Remove question: / });
  const order = await questions.evaluateAll((all) => all.map((b) => b.id));
  await questions.nth(1).click();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await questions.evaluateAll((all) => all.map((b) => b.id))).toEqual(order);

  // A newer change ends the undo.
  await questions.first().click();
  await questions.first().click();
  await page.getByRole("button", { name: "Close this message" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("highlights work with the keyboard", async ({ page }) => {
  await analyse(page);
  const quote = page.getByRole("button", { name: "by 20 March", exact: true });
  for (const key of ["Enter", "Space"]) {
    await page.getByRole("button", { name: /Menu page/ }).click();
    await expect(quote).toHaveAttribute("aria-pressed", "false");
    await quote.focus();
    await page.keyboard.press(key);
    await expect(quote).toHaveAttribute("aria-pressed", "true");
  }
});

test("words that no point covers can be asked, added or ignored", async ({ page }) => {
  await analyse(page);
  const heading = page.getByRole("heading", { name: "Not used yet" });
  await expect(heading).toBeVisible();
  await page.getByRole("button", { name: "Ignore: gallery" }).click();
  await expect(page.getByText("You have dealt with every leftover word.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await shot(page, "2b-unused");
  await page.getByRole("button", { name: "Ask about it: gallery" }).click();
  await expect(heading).toBeFocused();

  await step(page, "Questions");
  const asked = page.getByText("You wrote “gallery”. Should this be part of the project?");
  await expect(asked).toBeVisible();
  await page.getByRole("button", { name: "Remove question: What budget range do you have in mind?" }).click();
  await page.getByRole("button", { name: "Run the Builder Test" }).click();
  await expect(page.getByRole("button", { name: "Run it again" })).toBeVisible();
  await expect(asked).toBeVisible();
  await expect(page.getByText("What budget range")).toHaveCount(0);

  await step(page, "Paste");
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("button", { name: "Add to brief: gallery" }).click();
  await step(page, "Brief");
  await expect(page.getByRole("listitem").filter({ hasText: "gallery" })).toContainText("Added by you");
});

test("background words are explained and can still be added", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  const message = page.getByLabel("Your client's message");
  await message.fill(`${await message.inputValue()} Our old site was planned for 1 June.`);
  await page.getByRole("button", { name: "Check this message" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Our old site was planned for 1 June" });
  await expect(row).toContainText("Read as background, not as a request");
  await expect(page.getByRole("listitem").filter({ hasText: "gallery" })).not.toContainText("Read as background");
  await shot(page, "2c-background");
  await page.getByRole("button", { name: "Add to brief: Our old site was planned for 1 June" }).click();
  await step(page, "Brief");
  await expect(page.getByRole("listitem").filter({ hasText: "planned for 1 June" })).toContainText("Added by you");
});

test("a draft saved by an older version still opens", async ({ page }) => {
  await analyse(page);
  await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem("clarifybrief-draft-1")!);
    for (const key of ["unused", "sent", "dropped"]) delete draft[key];
    delete draft.analysis.unused;
    localStorage.setItem("clarifybrief-draft-1", JSON.stringify(draft));
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
  await step(page, "Questions");
  await expect(page.getByRole("button", { name: "Copy 5 questions" })).toBeVisible();
});

test("the brief shows what is still open, what a reply changed and a message to confirm", async ({ page }) => {
  await analyse(page);
  await step(page, "Brief");
  const ready = page.getByRole("region", { name: "Ready to start?" });
  await expect(ready).toContainText("4 of 8 essentials are clear");
  await expect(ready.getByRole("listitem").filter({ hasText: "Budget" })).toContainText("still open");
  await expect(page.getByRole("heading", { name: "What the client's replies changed" })).toHaveCount(0);
  await step(page, "Reply");
  await page.getByLabel("Your client's reply").fill("Budget is $900. Please finish by 5 April instead.");
  await page.getByRole("button", { name: "Find changes" }).click();
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await page.getByRole("button", { name: "Accept: Deadline: 5 April" }).click();
  await page.getByRole("button", { name: "Open the brief" }).click();
  await expect(ready.getByRole("listitem").filter({ hasText: "Budget" })).toContainText("clear");
  const changes = page.getByRole("region", { name: "What the client's replies changed" });
  await expect(changes.getByRole("listitem")).toHaveCount(2);
  await expect(changes).toContainText("New: Budget: $900");
  await expect(changes).toContainText("Deadline: by 20 March");
  await shot(page, "8-changes");
  await page.getByRole("button", { name: "Copy message to confirm" }).click();
  await expect.poll(() => clipboard(page)).toContain("please check that I understood you correctly");
  const text = await clipboard(page);
  expect(text).toContain("I will make:\n- ");
  expect(text).not.toContain("20 March");
  expect(text).toMatch(/Still open:\n(- .+\n)+/);
  expect(text).not.toMatch(/- (\w+): \1:/);
  await page.reload();
  await expect(changes.getByRole("listitem")).toHaveCount(2);
});

test("two answers about one missing point are both kept, with their questions", async ({ page }) => {
  await analyse(page);
  const missing = { id: "missing-budget", category: "content", statement: "Who provides the text and pictures", quote: null, label: "missing", kind: "detail", source: "client", reason: null, suggestion: null };
  const answer = (id: string, statement: string, answer_to: string) => ({
    id, before: missing, conflict: false,
    after: { ...missing, id, statement, label: "confirmed", source: "reply", quote: "Yes", answer_to },
  });
  await page.route("**/reply", (route) => route.fulfill({ json: { ai_calls: [], proposals: [
    answer("r1", "The client writes the text", "Will you write the text?"),
    answer("r2", "The client sends the photos", "Will you send the photos?"),
  ] } }));
  await step(page, "Reply");
  await page.getByLabel("Your client's reply").fill("1. Yes\n2. Yes");
  await page.getByRole("button", { name: "Find changes" }).click();
  await expect(page.locator("#main")).toContainText("“Yes” in answer to: Will you write the text?");
  await page.getByRole("button", { name: "Accept: The client writes the text" }).click();
  await page.getByRole("button", { name: "Accept: The client sends the photos" }).click();
  await page.getByRole("button", { name: "Open the brief" }).click();
  const changes = page.getByRole("region", { name: "What the client's replies changed" });
  await expect(changes).toContainText("New: The client sends the photos");
  await expect(changes).toContainText("in answer to: Will you send the photos?");
  await page.reload();
  await step(page, "Review");
  await expect(page.locator("#main")).toContainText("The client writes the text");
  await expect(page.locator("#main")).toContainText("The client sends the photos");
});

test("points can be shown by label, and a highlight always finds its point", async ({ page }) => {
  await analyse(page);
  const labels = page.getByRole("group", { name: "Show points by label" });
  await labels.getByRole("button", { name: /Missing$/ }).click();
  await expect(page.getByText("Showing 4 of 12 points.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Menu page/ })).toHaveCount(0);
  await page.getByRole("button", { name: "by 20 March", exact: true }).click();
  await expect(page.getByRole("button", { name: /Deadline: by 20 March/ })).toBeInViewport();
  await expect(page.getByText(/^Showing \d+ of/)).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [640, 900], [768, 1024], [844, 390], [1024, 768], [1920, 1080]]) {
  test(`every step fits a screen of ${width} by ${height}`, async ({ page }) => {
    test.skip(test.info().project.name === "phone", "The size is set here, so one run is enough.");
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByRole("button", { name: "See a finished example" }).click();
    for (const name of ["Review", "Brief", "Questions", "Reply", "Paste"]) {
      await step(page, name);
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(tooWide, name).toBeLessThanOrEqual(0);
      const tab = (await page.getByRole("navigation").getByRole("button", { name }).boundingBox())!;
      expect(tab.height, "steps must be easy to tap").toBeGreaterThanOrEqual(44);
    }
  });
}

test("while the AI reads, the message stays visible and nothing is marked as proved", async ({ page }) => {
  let answer = () => {};
  const wait = new Promise<void>((done) => { answer = done; });
  await page.route("**/analyze", async (route) => { await wait; await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "Reading what your client said" })).toBeInViewport();
  await expect(page.getByRole("status").filter({ hasText: "Reading the message" })).toBeVisible();
  await expect(page.locator("main")).toContainText("I'll send the photos.");
  await expect(page.locator("main .quote")).toHaveCount(0);
  await shot(page, "1b-loading");
  answer();
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
  await expect(page.locator(".bone, .fresh")).toHaveCount(0);
});

test("a failure brings the form back with the reason in view", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your client's message").fill("BROKEN: we need a modern bakery site");
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("alert")).toBeInViewport();
});

test("nothing moves for people who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).length);
  await page.route("**/analyze", async (route) => { await new Promise((r) => setTimeout(r, 400)); await route.continue(); });
  await page.goto("/");
  expect(await moving()).toBe(0);
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await expect(page.getByRole("heading", { name: "Reading what your client said" })).toBeVisible();
  expect(await moving()).toBe(0);
  await expect(page.getByRole("heading", { name: "What we found" })).toBeVisible();
  expect(await moving()).toBe(0);
});

test("after a decision the keyboard continues at the next change", async ({ page }) => {
  await analyse(page);
  await step(page, "Reply");
  await page.getByLabel("Your client's reply").fill("Budget is $900. Please finish by 5 April instead.");
  await page.getByRole("button", { name: "Find changes" }).click();
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await expect(page.getByRole("button", { name: "Accept: Deadline: 5 April" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Open the brief" })).toBeFocused();
  await expect(page.getByText("The brief holds 2 changes from your client's replies.")).toBeVisible();
});
