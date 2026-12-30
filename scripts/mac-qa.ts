/** What each kind of visitor is offered on the website's first page. */
import { chromium, expect as baseExpect } from "@playwright/test";
import express from "express";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const expect = baseExpect.configure({ timeout: 15000 });
const shots = resolve(".local/mac-qa");
await mkdir(shots, { recursive: true });
// Built apart from dist, which a running companion or installer build may be using.
const site = shots + "/site";
await build({ logLevel: "error", build: { outDir: site, emptyOutDir: true } });
const app = express();
app.use(express.static(site));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const website =
  "http://127.0.0.1:" + (server.address() as { port: number }).port;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const safari =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";

async function visit(options: Parameters<typeof browser.newContext>[0]) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  context.setDefaultTimeout(15000);
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(website);
  return { context, page, errors };
}

async function mac() {
  const { context, page, errors } = await visit({
    userAgent: safari,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await expect(
    page.getByRole("heading", { level: 1, name: "Galaxi isn’t on Mac yet" }),
  ).toBeVisible();
  // Nothing on the page may lead a Mac to the Windows installer or app.
  await expect(page.locator('a[href$=".exe"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /connect|pair/i })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Copy link for your PC" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    website,
  );
  await expect(page.locator(".village-stage")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: shots + "/mac-day.png" });
  await page.getByRole("button", { name: "Night" }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: shots + "/mac-night.png" });
  expect(errors).toEqual([]);
  await context.close();
}

async function macWithoutClipboard() {
  const { context, page } = await visit({
    userAgent: safari,
    viewport: { width: 390, height: 844 },
  });
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(Error("blocked"));
  });
  await page.getByRole("button", { name: "Copy link for your PC" }).click();
  await expect(page.getByRole("status")).toContainText(website);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: shots + "/mac-narrow.png", fullPage: true });
  await context.close();
}

/** Everyone else keeps the page they had. */
async function unchanged(options: Parameters<typeof visit>[0]) {
  const { context, page, errors } = await visit(options);
  await expect(
    page.getByRole("heading", { level: 1, name: "Connect your village" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download for Windows" }),
  ).toBeVisible();
  await expect(page.getByText("on Mac yet")).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
}

const checks = {
  "a Mac gets the Mac page": mac,
  "a Mac that blocks copying is shown the address": macWithoutClipboard,
  "Windows is unchanged": () => unchanged({}),
  "an iPad is unchanged": () =>
    unchanged({ userAgent: safari, hasTouch: true }),
};
try {
  const results = await Promise.allSettled(
    Object.values(checks).map((check) => check()),
  );
  results.forEach((result, i) => {
    const name = Object.keys(checks)[i];
    if (result.status === "fulfilled") console.log("PASS " + name);
    else {
      console.error("FAIL " + name + "\n" + result.reason);
      process.exitCode = 1;
    }
  });
} finally {
  await browser.close();
  server.close();
}
