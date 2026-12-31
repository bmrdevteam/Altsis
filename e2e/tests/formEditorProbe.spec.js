/** 양식 편집기를 진짜 브라우저로 눌러 본 기록을 남긴다. 합치지 않는 시험용 파일. */
import { HOME, TEACHER, test, expect, unique } from "./screen.js";
const API = "http://localhost:8080/api";
const ADMIN = { ...TEACHER, userId: "admin1" };
const MOD = "Control";
let n = 0;
const cell = (text, more = {}) => ({ id: `c${Date.now().toString(36)}${n++}`, type: "paragraph", data: { text }, ...more });
const para = (text, more = {}) => ({ id: `p${Date.now().toString(36)}${n++}`, type: "paragraph", data: { text, ...more } });
const tab = (rows, more = {}) => ({ id: `t${Date.now().toString(36)}${n++}`, type: "table", data: { columns: rows[0].map(() => 1), table: rows, ...more } });
const saw = (name, value) => console.log(`[본것] ${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`);

const make = async (openAs, data, type = "other") => {
  const page = await openAs(ADMIN);
  const title = unique("시험 양식");
  const res = await page.context().request.post(`${API}/forms`, { data: { title, type, data } });
  const { form } = await res.json();
  await page.goto(`${HOME}admin/forms/${form._id}`);
  await expect(page.locator("#editorPage")).toBeVisible();
  const read = async () => (await (await page.context().request.get(`${API}/forms/${form._id}`)).json()).form;
  const shot = (name) => page.screenshot({ path: `test-results/shots/${name}.png` });
  const text = () => page.locator("#editorPage").innerText();
  const save = async () => { await page.keyboard.press(`${MOD}+s`); await expect(page.getByText(/저장됨/)).toBeVisible({ timeout: 6000 }); };
  return { page, form, read, shot, text, save, title };
};
const editable = (page, i = 0) => page.locator('#editorPage [contenteditable="true"]').nth(i);

test("함께 고치기", async ({ openAs }) => {
  const one = await make(openAs, [para("가")], "print"); const other = await openAs(ADMIN);
  await other.goto(`${HOME}admin/forms/${one.form._id}`); await expect(other.locator("#editorPage")).toBeVisible();
  await editable(other).click(); await other.keyboard.press("End"); await other.keyboard.insertText("둘째 사람"); await other.keyboard.press(`${MOD}+s`); await expect(other.getByText(/저장됨/)).toBeVisible();
  await editable(one.page).click(); await one.page.keyboard.press("End"); await one.page.keyboard.insertText("첫 사람"); await one.page.keyboard.press(`${MOD}+s`);
  await expect(one.page.getByText(/먼저 저장했어요/)).toBeVisible(); await one.shot("conflict");
  one.page.on("dialog", (d) => { saw("뜬 창", d.message()); d.accept(); }); await one.page.getByRole("button", { name: "사본으로 저장" }).click(); await one.page.waitForURL((u) => !u.pathname.endsWith(one.form._id)); await expect(one.page.locator("#editorPage")).toContainText("첫 사람"); await one.shot("copy");
  saw("원본", (await one.read()).data[0].data.text); saw("사본 제목", await one.page.locator("header, [class*=title]").first().innerText().catch(() => ""));
});

test("함께 고치기: 덮어쓰기와 취소", async ({ openAs }) => {
  const one = await make(openAs, [para("가")], "print"); const other = await openAs(ADMIN);
  await other.goto(`${HOME}admin/forms/${one.form._id}`); await expect(other.locator("#editorPage")).toBeVisible();
  await editable(other).click(); await other.keyboard.press("End"); await other.keyboard.insertText("둘째"); await other.keyboard.press(`${MOD}+s`); await expect(other.getByText(/저장됨/)).toBeVisible();
  await editable(one.page).click(); await one.page.keyboard.press("End"); await one.page.keyboard.insertText("첫째"); await one.page.getByRole("button", { name: "저장", exact: true }).click();
  await one.page.getByRole("button", { name: "취소", exact: true }).click(); await one.page.waitForTimeout(200); saw("취소 뒤 화면", await one.text()); saw("취소 뒤 서버", (await one.read()).data[0].data.text);
  await one.page.getByRole("button", { name: "저장", exact: true }).click(); await one.page.getByRole("button", { name: "덮어쓰기" }).click(); await expect(one.page.getByText(/저장됨/)).toBeVisible(); saw("덮어쓴 뒤", (await one.read()).data[0].data.text);
  await editable(one.page).click(); await one.page.keyboard.press("End"); await one.page.keyboard.insertText("!"); await one.page.keyboard.press(`${MOD}+s`); await one.page.waitForTimeout(1500); saw("이어 저장", (await one.read()).data[0].data.text);
});
test("한글을 쓰다가 저장 단추", async ({ openAs }) => {
  const { page, read } = await make(openAs, [para("가"), tab([[cell("다"), cell("라")]])], "print"); const cdp = await page.context().newCDPSession(page);
  await editable(page).click(); await page.keyboard.press("End"); await cdp.send("Input.imeSetComposition", { text: "나", selectionStart: 1, selectionEnd: 1 });
  await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(1500); saw("쓰다가 저장 단추(문단)", (await read()).data[0].data.text);
  await editable(page, 1).click(); await page.waitForTimeout(80); await page.keyboard.press("End"); await cdp.send("Input.imeSetComposition", { text: "마", selectionStart: 1, selectionEnd: 1 });
  await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(1500); saw("쓰다가 저장 단추(칸)", (await read()).data[1].data.table[0].map((c) => c.data.text));
});
test("글 쓰다가 줄 넣고 이어 쓰기", async ({ openAs }) => {
  const { page, read, save } = await make(openAs, [tab([[cell("가"), cell("나")], [cell("다"), cell("라")]])], "print");
  await editable(page, 2).click(); await page.waitForTimeout(80); await page.keyboard.press("End"); await page.keyboard.insertText("1");
  const btns = page.locator("button:has(svg)"); void btns;
  await page.evaluate(() => { const row = [...document.querySelectorAll("[class*=sidebar] button")].filter((b) => !b.innerText.trim() && b.querySelector("svg") && !b.getAttribute("aria-label")); window.__n = row.length; row[2]?.click(); });
  saw("사이드바 그림 단추 수", await page.evaluate(() => window.__n)); await page.waitForTimeout(150); await page.keyboard.insertText("2"); await save();
  saw("줄 넣은 뒤", (await read()).data[0].data.table.map((r) => r.map((c) => c.data.text)));
});
test("휴대폰 폭", async ({ openAs }) => {
  const { page } = await make(openAs, [para("휴대폰 글"), tab([[cell("가나다"), cell("라마바"), cell("사아자")], [cell("1"), cell("2"), cell("3")]])], "print");
  await page.setViewportSize({ width: 390, height: 780 }); await page.reload(); await expect(page.locator("#editorPage")).toBeVisible();
  const box = async (l) => { const b = await l.boundingBox().catch(() => null); return b && Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])); };
  saw("본문", await box(page.locator("#editorPage"))); saw("표", await box(page.locator("#editorPage table"))); await page.locator("#editorPage td").first().click(); await page.waitForTimeout(200);
  saw("머리 단추", await page.evaluate(() => [...document.querySelectorAll("[class*=header_actions] button")].map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute("aria-label"), Math.round(r.left), Math.round(r.right), Math.round(r.top)]; })));
  saw("도구 줄", await box(page.getByTitle("아래로 이동").locator(".."))); saw("첫 칸", await box(page.locator("#editorPage td").first()));
  await page.getByRole("button", { name: "사이드바 열기" }).click(); await page.waitForTimeout(300); saw("옆 칸", await box(page.locator("[class*=sidebar_container]")));
});
test("문서로 보고 인쇄하기", async ({ openAs }) => {
  const H = { isHeader: true, backgroundColor: "#dbeafe" };
  const rows = [[cell("구분", H), cell("내용", { ...H, colSpan: 2 }), cell("가려짐")], [cell("세로", { rowSpan: 2 }), cell("A &amp; B"), cell("줄1<br>줄2")], [cell("가려짐"), cell("<strong>굵게</strong>"), cell("끝")]];
  const many = Array.from({ length: 45 }, (_, i) => [cell(`${i + 1}`), cell(`내용 ${i + 1}`)]);
  const blocks = [para("재학 증명서", { fontSize: "28px", textAlign: "center", fontWeight: 700 }), para("1 < 2 이고 A<B"), tab(rows, { width: 60 }), { id: "d1", type: "divider", data: {} }, tab(many), para("끝 글")];
  const { page, form } = await make(openAs, blocks, "print");
  const shape = (p, root) => p.evaluate((sel) => { const el = document.querySelector(sel); const w = el.getBoundingClientRect(); const t = [...el.querySelectorAll("table")].map((x) => { const r = x.getBoundingClientRect(); return [Math.round((100 * r.width) / w.width) + "%", Math.round((100 * (r.left - w.left)) / w.width) + "%"]; }); return { tables: t, text: el.innerText.replace(/\n+/g, "/").slice(0, 160) }; }, root);
  saw("편집 화면", await shape(page, "#editorPage"));
  saw("권한", (await page.context().request.put(`${API}/forms/${form._id}/permission`, { data: { student: true } })).status());
  const doc = await openAs({ ...TEACHER, userId: "student1", password: "Student1!" }); await doc.goto(`${HOME}docs`); await expect(doc.locator("[class*=editor_parser_container]").first()).toBeVisible(); await doc.waitForTimeout(800);
  saw("문서 글", (await doc.locator("body").innerText()).replace(/\n+/g, "/").slice(0, 300)); saw("문서", await shape(doc, "[class*=editor_parser_container]"));
  await doc.emulateMedia({ media: "print" }); saw("인쇄 폭 넘침", await doc.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])); saw("인쇄 때 보이는 단추", await doc.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim() || b.getAttribute("aria-label")).slice(0, 12)));
  const pdf = (await doc.pdf({ format: "A4", printBackground: false })).toString("latin1"); saw("인쇄 쪽수", (pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length);
});
