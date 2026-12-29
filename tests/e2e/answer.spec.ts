import { deflateRawSync } from "node:zlib";
import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

const link = (rows: unknown) => `/#answer=1.${deflateRawSync(JSON.stringify(rows)).toString("base64url")}`;
const clipboard = (page: Page) => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"));
const DAMAGED = "This link is incomplete. Ask for a new one.";

test("from the link to answers to accepted changes", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Questions" }).click();
  await page.getByRole("button", { name: "Copy answer link" }).click();
  const url = await clipboard(page);
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:8123\/#answer=1\.[\w-]+$/);
  const draft = await page.evaluate(() => localStorage.getItem("clarifybrief-draft-1"));

  const client = await context.newPage();
  const calls: string[] = [];
  client.on("request", (r) => r.url().match(/health|analyze|reply|builder/) && calls.push(r.url()));
  await client.goto(url);
  await expect(client.getByText("Do not enter passwords or card details.")).toBeVisible();
  const budget = client.getByRole("group", { name: /What budget range/ });
  await budget.getByRole("textbox").fill("Budget is $900.\nPlease finish by 5 April instead.");
  if (process.env.SHOTS) await client.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-6-answer.png`, fullPage: true });
  await client.getByRole("button", { name: "Copy my answers" }).click();
  const answers = await clipboard(client);
  expect(answers).toMatch(/^\d\. Budget is \$900\. Please finish by 5 April instead\.$/);
  expect(calls).toEqual([]);
  expect(await client.evaluate(() => localStorage.getItem("clarifybrief-draft-1"))).toBe(draft);

  await page.getByRole("button", { name: "I have the client's reply" }).click();
  await expect(page.getByText("Questions you sent (5)")).toBeVisible();
  await page.getByLabel("Your client's reply").fill(answers);
  await page.getByRole("button", { name: "Find changes" }).click();
  await page.getByRole("button", { name: "Accept: Budget: $900" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Brief" }).click();
  await expect(page.getByRole("paragraph").filter({ hasText: "Budget: $900" })).toBeVisible();
});

test("options, skipped questions and something else", async ({ page }) => {
  await page.goto(link([["Gallery?", ["Yes", "No"]], ["Budget?", []], ["Colours?", ["Red", "Blue"]]]));
  const first = page.getByRole("group", { name: "1. Gallery?" });
  await expect(page.getByText("0 of 3 answered")).toBeVisible();
  await first.getByRole("radio", { name: "Yes" }).check();
  await page.getByRole("group", { name: "3. Colours?" }).getByRole("radio", { name: "Something else" }).check();
  await page.getByLabel("Your answer to question 3").fill("  Green\n\nand gold ");
  await page.getByRole("button", { name: "Copy my answers" }).click();
  expect(await clipboard(page)).toBe("1. Yes\n3. Green and gold");
  await page.getByRole("button", { name: "Clear the answer to question 1" }).click();
  await expect(page.getByText("1 of 3 answered")).toBeVisible();
});

test("text in a link is only text", async ({ page }) => {
  await page.goto(link([["<img src=x onerror=alert(1)> see https://bad.example", ["<b>Yes</b>"]]]));
  await expect(page.getByText("<img src=x onerror=alert(1)> see https://bad.example")).toBeVisible();
  await expect(page.locator("main img, main a, main b")).toHaveCount(0);
});

test("damaged and oversized links are refused", async ({ page }) => {
  const good = link([["Gallery?", ["Yes"]]]);
  const bad = [
    good.slice(0, -6), "/#answer=1.%%%", "/#answer=2.abc", link([]), link([[1, []]]), link({ a: 1 }), link([["Q", ["x".repeat(400)]]]),
    link(Array.from({ length: 13 }, () => ["Q", []])), link([["x".repeat(5_000_000), []]]), `/#answer=1.${"A".repeat(9000)}`,
  ];
  for (const url of bad) {
    await page.goto("about:blank");
    await page.goto(url);
    await expect(page.getByRole("alert"), url.slice(0, 40)).toHaveText(DAMAGED);
  }
});
