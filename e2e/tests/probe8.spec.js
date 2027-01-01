/** 작은 불편 3가지를 고친 뒤 진짜 브라우저로 눌러 본 기록. 합치지 않는 시험용 파일. */
import { HOME, TEACHER, test, expect, unique } from "./screen.js";
const API = "http://localhost:8080/api";
const ADMIN = { ...TEACHER, userId: "admin1" };
const saw = (name, value) => console.log(`[본것] ${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
const SRC = "demo//archive//성적";
const chart = { id: "c1", type: "chart", data: { width: 100, title: "", chartType: "bar", source: SRC, categoryField: "과목", series: [{ field: "점수" }, { field: "반평균" }], aggregate: "avg", filters: [], sort: "original", palette: "default", height: "medium", valueLabels: "auto", showLegend: true, showGrid: true, smooth: false, showTable: false, unit: "" } };
const para = { id: "p1", type: "paragraph", data: { text: "글" } };
const create = async (page, title, type, data = [chart, para]) => (await (await page.context().request.post(`${API}/forms`, { data: { title, type, data } })).json()).form;
const open = async (page, form) => { await page.goto(`${HOME}admin/forms/${form._id}`); await expect(page.locator("#editorPage")).toBeVisible(); };
const tab = (page) => page.evaluate(() => decodeURIComponent(window.location.hash));
const Z = "Control+z", Y = "Control+Shift+z";

test("되돌리기 걸음", async ({ openAs }) => {
  const page = await openAs(ADMIN); await open(page, await create(page, unique("걸음"), "print"));
  await page.locator("[class*=chart_box]").first().click(); await page.waitForTimeout(400);
  const panel = page.locator("[class*=chart_panel]");
  const inputs = await panel.locator("input").evaluateAll((es) => es.map((e) => `${e.type}:${e.getAttribute("aria-label") || e.placeholder}`)); saw("입력 칸", inputs);
  const title = panel.locator("input[type=text]").last(); const values = () => panel.locator("input[type=text]").evaluateAll((es) => es.map((e) => e.value));
  for (const [i] of inputs.filter((x) => x.startsWith("text")).entries()) {
    const box = panel.locator("input[type=text]").nth(i); await box.click(); await box.pressSequentially("학기 성적", { delay: 30 }); const typed = await values();
    await page.keyboard.press(Z); const undone = await values(); await page.keyboard.press(Y); const redone = await values(); await page.keyboard.press(Z); saw(`칸 ${i}`, { 쓴뒤: typed, 되돌림: undone, 다시: redone });
  }
  await title.click(); await title.pressSequentially("가나", { delay: 30 }); await panel.getByRole("radio", { name: "꺾은선" }).click(); await title.click(); await title.press("End"); await title.pressSequentially("다라", { delay: 30 });
  const state = async () => [await title.inputValue(), await panel.getByRole("radio", { checked: true }).first().innerText()]; saw("섞어 쓴 뒤", await state()); for (let i = 1; i <= 3; i++) { await page.keyboard.press(Z); saw(`되돌리기 ${i}`, await state()); }
  await page.keyboard.press(Y); await page.keyboard.press(Y); await page.keyboard.press(Y); saw("모두 다시", await state());
  await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); saw("저장 뒤", (await page.locator("[class*=header_container]").innerText()).replace(/\n+/g, "/"));
});

test("본문 글과 되돌리기 단추", async ({ openAs }) => {
  const page = await openAs(ADMIN); await open(page, await create(page, unique("본문"), "print"));
  const text = page.locator("#editorPage [contenteditable=true]").first(); await text.click(); await page.keyboard.press("End"); await page.keyboard.type(" 더 쓴 글", { delay: 30 }); await page.waitForTimeout(200);
  const now = () => text.innerText(); saw("본문 쓴 뒤", await now()); await page.keyboard.press(Z); await page.waitForTimeout(200); saw("본문 되돌림", await now()); await page.keyboard.press(Y); await page.waitForTimeout(200); saw("본문 다시", await now());
});

for (const [type, name] of [["print", "출력"], ["syllabus", "강의계획서"], ["timetable", "시간표"], ["other", "기타"]]) test(`나간 뒤 탭 ${name}`, async ({ openAs }) => {
  const page = await openAs(ADMIN); page.on("dialog", (d) => { saw(`${name} 뜬 창`, d.message()); d.accept().catch(() => {}); });
  const title = unique(`탭 ${name}`); const form = await create(page, title, type, [para]);
  await open(page, form); await page.getByRole("button", { name: /양식 설정|설정/ }).first().click(); await page.getByText("복사", { exact: true }).last().click(); await page.waitForTimeout(1500); saw(`${name} 복사 뒤`, [await tab(page), await page.getByText(title).count()]);
  await open(page, form); await page.getByRole("button", { name: /목록/ }).first().click(); await page.waitForTimeout(1200); saw(`${name} 목록으로`, [await tab(page), await page.getByText(title).count()]);
});

test("저장 안 될 때 알림", async ({ openAs }) => {
  const page = await openAs(ADMIN); page.on("dialog", (d) => { saw("알림 글", d.message()); d.accept().catch(() => {}); });
  const title = unique("알림"); const form = await create(page, title, "print", [para]); await page.goto(`${HOME}admin/forms#출력`); await expect(page.getByText(title)).toBeVisible();
  await page.locator("tr,[class*=row]").filter({ hasText: title }).last().getByText("발급", { exact: true }).click(); await page.waitForTimeout(600);
  await page.getByLabel("신청", { exact: true }).evaluate((e) => e.click()); await page.getByText("지정", { exact: true }).first().click(); await page.getByText("저장", { exact: true }).last().click(); await page.waitForTimeout(800);
  await page.context().request.delete(`${API}/forms/${form._id}`).catch(() => {});
  const gone = await create(page, unique("사라진"), "print", [para]); await open(page, gone); await page.route("**/api/forms/**", (r) => r.request().method() === "PUT" ? r.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "http://localhost:3000", "access-control-allow-credentials": "true" }, body: JSON.stringify({ message: "이미 같은 이름의 양식이 있습니다." }) }) : r.continue());
  await page.locator("#editorPage [contenteditable=true]").first().click(); await page.keyboard.type("x"); await page.keyboard.press("Control+s"); await page.waitForTimeout(800);
});
