/** 그래프·권한·영어 화면을 진짜 브라우저로 눌러 본 기록. 합치지 않는 시험용 파일. */
import zlib from "node:zlib";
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



const fills = (buf) => { const t = buf.toString("latin1"); const out = {}; for (const m of t.matchAll(/stream\r?\n/g)) { const a = m.index + m[0].length, b = t.indexOf("endstream", a); let d; try { d = zlib.inflateSync(buf.subarray(a, b)).toString("latin1"); } catch { continue; } for (const c of d.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) rg/g)) { const [r, g, bl] = c.slice(1).map(Number); if (Math.max(r, g, bl) - Math.min(r, g, bl) > 0.15) { const k = [r, g, bl].map((x) => Math.round(x * 255)).join(","); out[k] = (out[k] || 0) + 1; } } } return out; };
test("인쇄한 범례 색", async ({ openAs }) => {
  const s = await asStudent(openAs, unique("범례"), [chart("둘", { chartType: "line", series: [{ field: "점수" }, { field: "반평균" }] })]); saw("범례 색", await s.evaluate(() => [...document.querySelectorAll("[class*=chart_swatch]")].map((e) => getComputedStyle(e).backgroundColor)));
  await s.emulateMedia({ media: "print" }); saw("배경 없이 인쇄", fills(await s.pdf({ format: "A4", printBackground: false }))); saw("배경 넣어 인쇄", fills(await s.pdf({ format: "A4", printBackground: true })));
});
test("영어: 자료 창", async ({ openAs }) => {
  test.setTimeout(60000); const page = await openAs(ADMIN_EN); dialogs(page, "영어 자료"); const cell = (type, data = {}) => ({ id: id(), type, data }); const form = await create(page, `Data ${Date.now().toString(36)}`, [{ id: id(), type: "table", data: { dataRepeat: { by: SRC, index: 1 }, columns: [1, 1], table: [[cell("paragraph", { text: "A" }), cell("data")], [cell("data"), cell("data")]] } }]); await open(page, form); await page.waitForTimeout(700);
  await page.locator("#editorPage table").first().locator("td").nth(1).click({ position: { x: 3, y: 3 } }); await page.waitForTimeout(300); await page.getByText("Connect data", { exact: true }).last().click(); await page.waitForTimeout(900); const box = page.locator("[class*=popup]").filter({ hasText: "Save" }).last(); saw("자료 창", [await korean(page), await cut(page, "[class*=popup] *"), (await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-1300)]); void box;
  saw("빈 이름 단추", await page.locator("[class*=popup] button").evaluateAll((l) => l.filter((e) => !(e.innerText.trim() || e.title || e.getAttribute("aria-label"))).length));
});
