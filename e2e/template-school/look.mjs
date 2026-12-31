/** 공개한 활동을 내는 사람의 화면(휴대전화 390px, PC 1280px)에서 열어 그림으로 남기고, 가로로 넘치는지·화면 오류가 없는지·모든 칸 이름이 보이는지 본다. */
import fs from "node:fs";
import { createRequire } from "node:module";
import { PASSWORDS, castOf } from "./cast.mjs";

const { chromium } = createRequire(new URL("../package.json", import.meta.url))("@playwright/test");
const [, , resultFile, boardId, folder] = process.argv;
fs.mkdirSync(folder, { recursive: true });
const seeds = "../../backend/seed/templates";
const fieldsOf = new Map(fs.readdirSync(seeds).filter((n) => n.startsWith("activity-")).map((n) => JSON.parse(fs.readFileSync(`${seeds}/${n}`, "utf8"))).map((f) => [f.title, f.payload.fields]));
const browser = await chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH || undefined });
let bad = 0;
for (const { title, id } of JSON.parse(fs.readFileSync(resultFile, "utf8"))) {
  const direct = fieldsOf.get(title).every((one) => one.permission === "owner");
  const who = direct ? "teacher1" : castOf(title).by;
  for (const [size, viewport] of [["phone", { width: 390, height: 844 }], ["pc", { width: 1280, height: 860 }]]) {
    const context = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: size === "phone", hasTouch: size === "phone", deviceScaleFactor: size === "phone" ? 2 : 1 });
    await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.request.post("http://localhost:8080/api/users/login/local", { data: { academyId: "demo", userId: who, password: PASSWORDS[who] } });
    await page.goto(`http://localhost:3030/demo/demo/boards/${boardId}?form=${id}${direct ? "" : "&mode=respond"}#activities`);
    const first = fieldsOf.get(title).find((one) => !one.displayCondition && (direct || one.permission !== "owner"));
    const why = [];
    await page.getByText(first.label, { exact: false }).first().waitFor({ timeout: 15000 }).catch(() => why.push(`첫 칸 「${first.label}」이 안 보임`));
    await page.waitForTimeout(500);
    const text = await page.locator("body").innerText();
    const missing = fieldsOf.get(title).filter((one) => !one.displayCondition && one.permission !== "owner" && !text.includes(one.label)).map((one) => one.label);
    if (missing.length) why.push(`안 보이는 칸: ${missing.join(", ")}`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) why.push(`가로로 ${over}px 넘침`);
    if (errors.length) why.push(`화면 오류: ${errors[0]}`);
    await page.screenshot({ path: `${folder}/${title.replace(/[^\w가-힣]+/g, "-")}-${size}.png` });
    if (why.length) { bad += 1; console.log(`미달  ${title} (${size}): ${why.join(" · ")}`); }
    await context.close();
  }
}
await browser.close();
console.log(`화면 미달 ${bad}`);
