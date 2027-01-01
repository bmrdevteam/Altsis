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


const openPanel = async (page) => { await page.locator("[class*=chart_box]").first().click(); await page.waitForTimeout(400); return page.evaluate(() => { const p = document.querySelector("[class*=chart_panel]"); const r = p.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth, ...[...p.querySelectorAll("select,button,input")].filter((e) => e.getBoundingClientRect().right > r.right + 1).map((e) => `${e.tagName}:${e.getAttribute("aria-label") || e.innerText}:${Math.round(e.getBoundingClientRect().left)}-${Math.round(e.getBoundingClientRect().right)}`)]; }); };
for (const [tag, who2] of [["한국어", ADMIN], ["영어", ADMIN_EN]]) test(`그래프 패널 폭 ${tag}`, async ({ openAs }) => {
  const page = await openAs(who2); const F = [{ key: "f", by: "과목", operator: "===", value: "수학" }];
  for (const [name, more] of [["값 하나", {}], ["값 하나와 조건", { filters: F }], ["값 둘", { series: [{ field: "점수" }, { field: "반평균" }] }], ["긴 필드", { source: "demo//evaluation", categoryField: "1/단위수[합산]" }]]) { const form = await create(page, unique(`폭 ${tag} ${name}`), [chart("", more)]); await open(page, form); await page.waitForTimeout(700); saw(`패널 ${tag} ${name}`, await openPanel(page)); const x = page.getByRole("button", { name: /빼기|Remove/ }).first(); if (await x.count()) { const b = await x.boundingBox(); saw(`빼기 단추 ${tag} ${name}`, await page.evaluate(([cx, cy]) => { const e = document.elementFromPoint(cx, cy); return e ? e.closest("button")?.getAttribute("aria-label") ?? e.tagName : "화면 밖"; }, [b.x + b.width / 2, b.y + b.height / 2])); } }
});

test("발급 설정 창", async ({ openAs }) => {
  const page = await openAs(ADMIN); dialogs(page, "발급"); const title = unique("발급 화면"); const form = await create(page, title, [para("가")]); await page.goto(`${HOME}admin/forms#출력`); await expect(page.getByText(title)).toBeVisible();
  await page.locator("tr,[class*=row]").filter({ hasText: title }).last().getByText("발급", { exact: true }).click(); await page.waitForTimeout(600); const body = async () => (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-170); saw("창", await body());
  const flip = async (name) => { await page.getByLabel(name, { exact: true }).evaluate((e) => e.click()); await page.waitForTimeout(200); }; const save = async () => { await page.getByText("저장", { exact: true }).last().click(); await page.waitForTimeout(700); return page.getByLabel("신청", { exact: true }).count(); }; await flip("신청"); saw("신청 켠 뒤", await body());
  await page.getByText("지정", { exact: true }).first().click(); await page.waitForTimeout(200); saw("사람 없이 저장: 창 남음", await save()); await flip("신청"); saw("신청 끈 창", await body()); saw("신청 끄고 저장: 창 남음", await save()); saw("저장된 발급", (await read(page, form)).issue ?? "없음");
});

test("저장 안 되는 자리", async ({ openAs }) => {
  const page = await openAs(ADMIN); dialogs(page, "저장"); page.on("request", (r) => { if (r.method() === "PUT") saw("저장 요청", r.url().slice(-40)); }); const cell = (type, data = {}) => ({ id: id(), type, data }); const form = await create(page, unique("저장 자리"), [para("가"), { id: id(), type: "table", data: { columns: [1, 1], table: [[cell("paragraph", { text: "A" }), cell("data")], [cell("paragraph", { text: "B" }), cell("select")]] } }, chart("그")]); await open(page, form); await page.waitForTimeout(700); const st = async () => (await page.getByRole("status").allInnerTexts()).join("|");
  const dirty = async () => { await page.locator("[class*=chart_box]").first().click(); await page.getByLabel("그래프 제목").fill(unique("제목")); }; const cells = page.locator("#editorPage table").first().locator("td");
  for (const i of [0, 1, 3]) { await dirty(); await cells.nth(i).click({ position: { x: 3, y: 3 } }); await page.waitForTimeout(250); saw(`칸 ${i} 초점`, await page.evaluate(() => document.activeElement?.tagName)); await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); saw(`칸 ${i} Ctrl+S 뒤`, await st()); }
  await dirty(); await cells.nth(3).click(); await page.waitForTimeout(250); await page.keyboard.press("Escape"); await page.waitForTimeout(100); await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); saw("선택 칸 Esc 뒤 Ctrl+S", await st());
  await dirty(); await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); saw("그래프 칸에서 Ctrl+S", await st());
});

test("영어: 자료 칸과 자료 창", async ({ openAs }) => {
  test.setTimeout(60000); const page = await openAs(ADMIN_EN); dialogs(page, "영어 자료"); const cell = (type, data = {}) => ({ id: id(), type, data }); const form = await create(page, `Data ${Date.now().toString(36)}`, [{ id: id(), type: "table", data: { columns: [1, 1, 1], table: [[cell("paragraph", { text: "A" }), cell("data"), cell("checkbox")], [cell("time"), cell("timeRange"), cell("input")]] } }]); await open(page, form); await page.waitForTimeout(700); const cells = page.locator("#editorPage table").first().locator("td");
  for (let i = 0; i < 6; i++) { await cells.nth(i).click({ position: { x: 3, y: 3 }, timeout: 4000 }).catch(() => saw("못 누름", String(i))); await page.waitForTimeout(250); saw(`칸 ${i}`, [await korean(page), await cut(page, "[class*=sidebar] *"), (await page.locator("[class*=sidebar_container]").innerText()).replace(/\n+/g, "/").slice(-160)]); }
  await cells.nth(1).click({ position: { x: 3, y: 3 } }); await page.waitForTimeout(300); await page.locator("[title='Connect data']").first().click({ timeout: 4000 }).catch((e) => saw("자료 단추", e.message.slice(0, 80))); await page.waitForTimeout(900); saw("자료 창", [await korean(page), (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-900), await cut(page, "button,label,span,div")]);
});

test("긴 문서 끝의 빈 자리", async ({ openAs }) => {
  const s = await asStudent(openAs, unique("빈 자리"), [chart("1"), chart("2"), chart("3"), chart("4"), chart("5"), para("끝")]); await s.setViewportSize({ width: 1280, height: 800 }); await s.waitForTimeout(500); saw("PC 문서", await shape(s)); await s.mouse.move(600, 500); for (let i = 0; i < 12; i++) { await s.mouse.wheel(0, 600); await s.waitForTimeout(60); } saw("끝까지 내린 뒤", await s.evaluate(() => [Math.round(window.scrollY), document.scrollingElement.scrollHeight, document.querySelector("[class*=docs_top]")?.getBoundingClientRect().top]));
  const a = await openAs(ADMIN); const form = await create(a, unique("편집 빈 자리"), [chart("1"), chart("2"), chart("3"), chart("4"), para("끝")]); await open(a, form); await a.waitForTimeout(800); saw("편집기", await shape(a)); await a.mouse.move(500, 400); for (let i = 0; i < 12; i++) { await a.mouse.wheel(0, 600); await a.waitForTimeout(60); } saw("편집기 끝", await a.evaluate(() => [Math.round(window.scrollY), document.scrollingElement.scrollHeight, document.querySelector("[class*=header_container]")?.getBoundingClientRect().top]));
});
