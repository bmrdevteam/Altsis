/** 그래프·권한·영어 화면을 진짜 브라우저로 눌러 본 기록. 합치지 않는 시험용 파일. */
import { HOME, TEACHER, test, expect, unique } from "./screen.js";
const API = "http://localhost:8080/api";
const who = (userId, password = "Teacher1!") => ({ ...TEACHER, userId, password });
const ADMIN = who("admin1"), ADMIN_EN = who("adminen"), TEACH = who("teacher1"), TEACH_EN = who("teacheren"), STU = who("student1", "Student1!"), STU2 = who("student2", "Student1!"), STU_EN = who("studenten"), PARENT = who("parent1");
const saw = (name, value) => console.log(`[본것] ${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
let n = 0; const id = () => `b${Date.now().toString(36)}${n++}`;
const para = (text, more = {}) => ({ id: id(), type: "paragraph", data: { text, ...more } });
const SRC = "demo//archive//성적";
const BASE = { width: 100, title: "", chartType: "bar", source: SRC, categoryField: "과목", series: [{ field: "점수" }], aggregate: "avg", filters: [], sort: "original", palette: "default", height: "medium", valueLabels: "auto", showLegend: true, showGrid: true, smooth: false, showTable: false, unit: "" };
const chart = (title, more = {}) => ({ id: id(), type: "chart", data: { ...BASE, title, ...more } });
const create = async (page, title, data, type = "print") => { const r = await page.context().request.post(`${API}/forms`, { data: { title, type, data } }); const j = await r.json(); if (!j.form) throw new Error(JSON.stringify(j)); return j.form; };
const open = async (page, form) => { await page.goto(`${HOME}admin/forms/${form._id}`); await expect(page.locator("#editorPage")).toBeVisible(); };
const read = async (page, form) => (await (await page.context().request.get(`${API}/forms/${form._id}`)).json()).form;
const dialogs = (page, tag) => page.on("dialog", (d) => { saw(`${tag} 뜬 창`, d.message()); d.accept().catch(() => {}); });
const putPerm = (page, form, data) => page.context().request.put(`${API}/forms/${form._id}/permission`, { data });
const pickForm = async (page, title) => { await page.locator("[class*=formPick]").click(); await page.getByText(title, { exact: true }).last().click(); await page.waitForTimeout(700); };

/** 그래프마다 그린 글, 깨진 숫자, 밖으로 나간 글, 서로 겹친 글 */
const look = (page) => page.evaluate(() => [...document.querySelectorAll("[class*=editor_chart__], [class*=_chart__]")].filter((c) => c.querySelector("[class*=chart_box]")).map((c) => {
  const box = c.querySelector("[class*=chart_box]").getBoundingClientRect(); const svg = c.querySelector("svg"); const out = { 제목: c.querySelector("[class*=chart_title]")?.innerText ?? "", 폭: Math.round(box.width) };
  const legend = [...c.querySelectorAll("[class*=chart_legend_item]")].map((e) => e.innerText); if (legend.length) out.범례 = legend;
  if (!svg) { out.빈 = c.innerText; return out; }
  const texts = [...svg.querySelectorAll("text")].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() })); out.글 = texts.map((x) => x.t).join("|");
  out.막대 = svg.querySelectorAll("path").length;
  const bad = [...svg.querySelectorAll("*")].flatMap((e) => [...e.attributes].filter((a) => /NaN|undefined|Infinity/.test(a.value)).map((a) => `${e.tagName}.${a.name}`)); if (bad.length) out.깨짐 = bad.slice(0, 5);
  const off = texts.filter(({ r }) => r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2).map((x) => x.t); if (off.length) out.밖 = off;
  const over = []; texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => { const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 3 && h > 4) over.push(`${a.t}×${b.t}`); })); if (over.length) out.겹침 = over.slice(0, 8);
  const tb = c.querySelector("table"); out.표 = [...tb.querySelectorAll("tr")].map((r) => [...r.children].map((x) => x.innerText.trim() || x.textContent).join(",")).join("/"); return out;
}));


const korean = (page) => page.evaluate(() => { const has = /[가-힣]/; const out = new Set(); const shown = (e) => e.getClientRects().length > 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (has.test(w.currentNode.data) && e && !/SCRIPT|STYLE/.test(e.tagName) && (shown(e) || e.tagName === "OPTION")) out.add(w.currentNode.data.trim().slice(0, 50)); } document.querySelectorAll("*").forEach((e) => { if (shown(e)) for (const a of ["aria-label", "title", "placeholder", "alt"]) { const v = e.getAttribute(a); if (v && has.test(v)) out.add(`${a}=${v.slice(0, 50)}`); } }); return [...out]; });
const cut = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && e.innerText.trim() && getComputedStyle(e).overflowX !== "visible" && e.children.length < 3).map((e) => `${e.tagName}:${e.innerText.trim().slice(0, 40)} ${e.clientWidth}<${e.scrollWidth}`).slice(0, 15), sel);


const shape = (page) => page.evaluate(() => { const root = document.scrollingElement; const wide = [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 2).map((e) => `${e.tagName}.${String(e.className?.baseVal ?? e.className).split(" ").pop().slice(0, 40)}:${Math.round(e.getBoundingClientRect().right)}`); return { 폭: [root.scrollWidth, innerWidth], 높이: [root.scrollHeight, innerHeight], 넓은것: wide.slice(0, 8), 수: wide.length }; });
const asStudent = async (openAs, title, blocks) => { const a = await openAs(ADMIN); const form = await create(a, title, blocks); await putPerm(a, form, { student: true }); const s = await openAs(STU); await s.goto(`${HOME}docs`); await s.waitForTimeout(2000); await pickForm(s, title); return s; };
const pages = async (s) => { await s.emulateMedia({ media: "print" }); await s.waitForTimeout(300); const pdf = (await s.pdf({ format: "A4", printBackground: false })).toString("latin1"); await s.emulateMedia({ media: null }); return (pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length; };

test("휴대폰 넘침과 인쇄 쪽수", async ({ openAs }) => {
  test.setTimeout(90000);
  for (const [name, blocks] of [["글만", [para("글")]], ["그래프 하나", [para("글"), chart("하나")]], ["긴 표 숨김", [chart("긴", { series: [{ field: "점수", label: "아주 긴 이름의 값 하나입니다 정말로" }, { field: "반평균", label: "아주 긴 이름의 값 둘입니다 정말로" }] })]], ["보이는 표", [chart("표", { showTable: true })]], ["그래프 셋", [chart("1"), chart("2"), chart("3")]], ["좁은 것", [chart("좁음", { width: 25, showTable: true })]]]) {
    const s = await asStudent(openAs, unique(name), blocks); saw(`${name} 인쇄 쪽수`, await pages(s)); await s.setViewportSize({ width: 390, height: 780 }); await s.waitForTimeout(600); saw(`${name} 휴대폰`, await shape(s));
    if (name === "그래프 셋") { const svg = s.locator("[class*=chart_box] svg").first(); const b = await svg.boundingBox(); for (const f of [0.15, 0.3, 0.9]) { await s.mouse.move(b.x + b.width * f, b.y + b.height * 0.83); await s.waitForTimeout(80); saw(`휴대폰 설명 ${f}`, await s.evaluate(() => { const t = [...document.querySelectorAll("[class*=chart_tooltip]")][0]; if (!t) return "안 뜸"; const r = t.getBoundingClientRect(); return [t.innerText.replace(/\n+/g, " "), Math.round(r.left), Math.round(r.right), innerWidth]; })); } }
  }
});

test("설명 상자가 가장자리에서 잘리나", async ({ openAs }) => {
  const s = await asStudent(openAs, unique("설명"), [chart("선", { chartType: "line", categoryField: "과목", series: [{ field: "점수", label: "아주 긴 이름의 점수 값입니다" }] })]); await s.setViewportSize({ width: 390, height: 780 }); await s.waitForTimeout(600); const b = await s.locator("[class*=chart_box] svg").first().boundingBox();
  for (const f of [0.18, 0.5, 0.95]) { await s.mouse.move(b.x + b.width * f, b.y + b.height * 0.5); await s.waitForTimeout(100); saw(`선 설명 ${f}`, await s.evaluate(() => { const t = [...document.querySelectorAll("[class*=chart_tooltip]")][0]; if (!t) return "안 뜸"; const r = t.getBoundingClientRect(); const clip = []; for (let p = t.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX !== "visible") { const q = p.getBoundingClientRect(); clip.push([String(p.className).slice(-25), Math.round(q.left), Math.round(q.right)]); } } return [t.innerText.replace(/\n+/g, " "), Math.round(r.left), Math.round(r.right), Math.round(r.top), clip.slice(0, 2)]; })); }
});

test("그래프 되돌리기 걸음", async ({ openAs }) => {
  const page = await openAs(ADMIN); const form = await create(page, unique("걸음"), [chart("")]); await open(page, form); await page.waitForTimeout(500); await page.locator("[class*=chart_box]").first().click(); await page.getByLabel("그래프 제목").click(); await page.keyboard.type("가나다라마바사", { delay: 20 });
  const undo = page.getByRole("button", { name: /실행 취소/ }).first(); const steps = []; for (let i = 0; i < 9 && await undo.isEnabled(); i++) { await undo.click(); await page.waitForTimeout(60); steps.push(await page.locator("[class*=chart_title]").count() ? await page.locator("[class*=chart_title]").first().innerText() : "(없음)"); } saw("제목 되돌리기", steps); saw("처음으로 온 뒤 단추", await undo.isEnabled());
  await page.keyboard.press("Control+s"); await page.waitForTimeout(800); saw("저장 뒤 단추", await undo.isEnabled());
  await page.getByLabel("그래프 제목").click(); await page.keyboard.type("라"); await page.keyboard.press("Control+z"); await page.waitForTimeout(100); saw("칸 안에서 Ctrl+Z", await page.getByLabel("그래프 제목").inputValue());
});

test("그래프 가로 배치와 많은 항목", async ({ openAs }) => {
  const s = await asStudent(openAs, unique("배치"), [chart("왼", { width: 50 }), chart("오", { width: 50, chartType: "pie" }), chart("음수", { min: -50, max: 50, valueLabels: "all" }), chart("가로 범위", { chartType: "barHorizontal", min: 0, max: 50, valueLabels: "all" })]); await s.waitForTimeout(500);
  saw("자리", await s.evaluate(() => [...document.querySelectorAll("[class*=chart_box]")].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }))); for (const c of await look(s)) saw("배치", c);
  const d = await s.evaluate(() => [...document.querySelectorAll("[class*=chart_legend_item]")].length); saw("범례 수", d);
});

test("발급 설정 창", async ({ openAs }) => {
  const page = await openAs(ADMIN); dialogs(page, "발급"); const title = unique("발급 화면"); const form = await create(page, title, [para("가")]); await page.goto(`${HOME}admin/forms#출력`); await expect(page.getByText(title)).toBeVisible(); page.on("response", async (r) => { if (/\/issue$/.test(r.url())) saw("발급 저장 답", [r.status(), (await r.text()).slice(0, 160)]); });
  await page.locator("tr,[class*=row]").filter({ hasText: title }).last().getByText("발급", { exact: true }).click(); await page.waitForTimeout(600); const box = page.locator("[class*=popup]").filter({ hasText: "저장" }).last(); const text = async () => (await box.innerText()).replace(/\n+/g, "/"); saw("창", await text());
  const flip = async (name) => { await page.getByLabel(name, { exact: true }).evaluate((e) => e.click()); await page.waitForTimeout(200); }; await flip("신청"); saw("신청 켠 뒤", await text());
  await box.getByText("지정", { exact: true }).first().click(); await page.waitForTimeout(200); await box.getByText("저장", { exact: true }).click(); await page.waitForTimeout(600); saw("사람 없이 저장: 창 남음", await page.getByLabel("신청", { exact: true }).count());
  await flip("신청"); saw("신청 끈 창", await text()); await box.getByText("저장", { exact: true }).click(); await page.waitForTimeout(600); saw("신청 끄고 저장: 창 남음", await page.getByLabel("신청", { exact: true }).count()); saw("저장된 발급", (await read(page, form)).issue ?? "없음");
});

test("영어: 편집기 자료 창과 그래프", async ({ openAs }) => {
  test.setTimeout(90000); const page = await openAs(ADMIN_EN); dialogs(page, "영어 편집기"); const form = await create(page, `English editor ${Date.now().toString(36)}`, [para("Hello"), { id: id(), type: "table", data: { columns: [1, 1], table: [[{ id: id(), type: "paragraph", data: { text: "A" } }, { id: id(), type: "data", data: {} }], [{ id: id(), type: "paragraph", data: { text: "B" } }, { id: id(), type: "select", data: {} }]] } }, { id: id(), type: "image", data: { src: "", alt: "", width: 100, alignment: "center", placed: true } }, chart("Chart", { series: [{ field: "점수" }, { field: "반평균" }] })]); await open(page, form); await page.waitForTimeout(1000);
  const chartBox = page.locator("[class*=chart_box]").first(); await chartBox.click({ timeout: 5000 }); await page.waitForTimeout(400); saw("그래프 패널", await korean(page)); saw("그래프 패널 글", (await page.locator("[class*=chart_panel]").innerText()).replace(/\n+/g, "/")); saw("그래프 패널 잘림", await cut(page, "[class*=chart_panel] *"));
  saw("패널 밖으로 나간 것", await page.evaluate(() => { const p = document.querySelector("[class*=chart_panel]"); const r = p.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth, ...[...p.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > r.right + 1).map((e) => `${e.tagName}:${(e.innerText || e.getAttribute("aria-label") || "").slice(0, 25)}:${Math.round(e.getBoundingClientRect().right)}`).slice(0, 10)]; }));
  for (const t of ["Radar", "Donut", "Line"]) { await page.getByRole("radio", { name: t, exact: true }).click({ timeout: 5000 }); await page.waitForTimeout(150); saw(`그래프 ${t}`, [await korean(page), (await look(page))[0]?.글]); } await page.getByRole("button", { name: /Add condition/ }).click({ timeout: 5000 }); await page.waitForTimeout(200); saw("조건 넣은 뒤", [await cut(page, "[class*=chart_panel] *"), (await page.locator("[class*=chart_filter_row]").innerText()).replace(/\n+/g, "/")]);
  await page.locator("[class*=dummyImage], [class*=image]").first().click({ timeout: 4000 }).catch(() => saw("그림 못 누름", "")); await page.waitForTimeout(300); saw("그림 패널", await korean(page));
  const cells = page.locator("#editorPage table").first().locator("td"); for (const i of [0, 1, 3]) { await cells.nth(i).click({ timeout: 4000 }).catch(() => saw("칸 못 누름", String(i))); await page.waitForTimeout(300); const names = await page.locator("[class*=sidebar] button").evaluateAll((l) => l.map((x) => x.innerText.trim() || x.title).filter(Boolean)); saw(`칸 ${i} 단추`, names.slice(0, 60)); }
  for (const name of [/Connect data/i, /Data options/i, /Choose data/i]) { const b = page.getByText(name).first(); if (await b.count()) { await b.click({ timeout: 4000 }).catch((e) => saw("못 누름", e.message.slice(0, 60))); await page.waitForTimeout(700); saw(`자료 창 ${name}`, [await korean(page), (await page.locator("[class*=popup]").filter({ hasText: /./ }).last().innerText({ timeout: 2000 }).catch(() => "")).replace(/\n+/g, "/").slice(0, 700)]); await page.keyboard.press("Escape"); await page.waitForTimeout(200); } else saw("없음", String(name)); }
  await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); saw("저장 표시", await page.getByRole("status").allInnerTexts()); saw("머리 단추", await page.locator("[class*=header] button").evaluateAll((l) => l.map((x) => x.getAttribute("aria-label") || x.innerText)));
  await page.getByRole("button", { name: /settings/i }).first().click({ timeout: 5000 }); await page.waitForTimeout(500); await page.getByText("Permissions", { exact: true }).last().click({ timeout: 4000 }); await page.waitForTimeout(300); saw("설정 권한", [await korean(page), (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-300)]);
});

test("영어: 발급 창과 신청", async ({ openAs }) => {
  const page = await openAs(ADMIN_EN); dialogs(page, "영어 발급"); const title = `Issue ${Date.now().toString(36)}`; const form = await create(page, title, [para("A")]); await page.goto(`${HOME}admin/forms#출력`); await expect(page.getByText(title)).toBeVisible(); await page.locator("tr,[class*=row]").filter({ hasText: title }).last().getByText("Issuing", { exact: true }).click(); await page.waitForTimeout(700); saw("창", [await korean(page), (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-420)]);
  await page.locator("[class*=popup] input[type=checkbox]").nth(1).evaluate((e) => e.click()); await page.waitForTimeout(300); saw("신청 켠 창", [await korean(page), await page.locator("[class*=popup] input").evaluateAll((l) => l.map((x) => x.value)), (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-420)]); await page.getByText("Fixed", { exact: true }).or(page.getByText("Assigned", { exact: true })).first().click({ timeout: 3000 }).catch(() => saw("지정 못 누름", "")); await page.waitForTimeout(200); await page.getByText("Save", { exact: true }).last().click({ timeout: 4000 }); await page.waitForTimeout(700); void form;
});
