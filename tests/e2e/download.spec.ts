import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { expect, type Page, test } from "../../frontend/node_modules/@playwright/test/index.js";

/** Reads one file from a zip through its list of contents at the end. */
function unzip(zip: Buffer, name: string): string {
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1")) + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const [size, nameLength, extra, comment, start] = [zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) === name) {
      const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
      const data = zip.subarray(from, from + size);
      return (zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    at += 46 + nameLength + extra + comment;
  }
  throw new Error(`${name} is not in the file`);
}

async function brief(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Check this message" }).click();
  await page.getByRole("button", { name: "Edit the brief" }).click();
  await page.getByRole("textbox", { name: "Add to Agreed details" }).fill("Deposit ₹5,000, नमस्ते & <b>");
  await page.getByRole("textbox", { name: "Add to Agreed details" }).press("Enter");
  await page.getByRole("checkbox", { name: "Done: Menu page" }).check();
}

test("the Word file holds the whole brief", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await brief(page);
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Word file" }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe("project-brief.docx");
  if (process.env.SHOTS) await file.saveAs(`${process.env.SHOTS}/project-brief.docx`);
  const text = unzip(readFileSync(await file.path()), "word/document.xml").replace(/<[^>]+>/g, "");
  for (const part of ["DRAFT", String(new Date().getFullYear()), "☑ Menu page", "☐ Contact form", "“a menu page”", "No blog",
    "Deposit ₹5,000, नमस्ते &amp; &lt;b&gt; (added by us)", "To be confirmed", "Budget: How much the client can spend"]) {
    expect(text).toContain(part);
  }
  expect(problems).toEqual([]);
});

test("the printed page has the brief and no controls", async ({ page }) => {
  await brief(page);
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Print or save as PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("button:visible, input:visible, textarea:visible, nav:visible")).toHaveCount(0);
  const paper = page.locator("article");
  await expect(paper).toBeVisible();
  for (const part of ["Project brief (DRAFT)", "☑ Menu page", "“a menu page”", "(added by us)", "To be confirmed"]) await expect(paper).toContainText(part);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-7-print.png`, fullPage: true });
});
