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

const CHARTS = [
  ...["bar", "barHorizontal", "barStacked", "line", "area", "pie", "donut", "radar"].map((t) => chart(`기본 ${t}`, { chartType: t, valueLabels: "all" })),
  ...["bar", "barHorizontal", "barStacked", "line", "radar", "donut"].map((t) => chart(`둘 ${t}`, { chartType: t, series: [{ field: "점수" }, { field: "반평균", label: "반 평균" }], filters: [{ key: "f", by: "과목", operator: "!==", value: "영어" }], valueLabels: "all", unit: "점", min: 0, max: 100, aggregate: t === "donut" ? "sum" : "avg" })),
  chart("같은 필드 둘", { series: [{ field: "점수", label: "가" }, { field: "점수", label: "나" }] }), chart("최소 60", { min: 60, max: 100 }), chart("최소>최대", { min: 90, max: 10 }), chart("최소만 2000", { min: 2000 }),
  chart("개수", { aggregate: "count", categoryField: "등급", series: [{ field: "과목" }] }), chart("원 한 조각", { chartType: "pie", filters: [{ key: "f", by: "과목", operator: "===", value: "영어" }] }), chart("원 0뿐", { chartType: "pie", filters: [{ key: "f", by: "학년도", operator: "===", value: "2026" }, { key: "g", by: "과목", operator: "===", value: "국어" }] }),
  chart("방사형 두 개", { chartType: "radar", filters: [{ key: "f", by: "학년도", operator: "===", value: "2024" }] }), chart("조건 비어 있음", { filters: [{ key: "f", by: "점수", operator: "empty", value: "" }] }), chart("조건 안 맞음", { filters: [{ key: "f", by: "과목", operator: "===", value: "없음" }] }),
  chart("글만 있는 값", { series: [{ field: "등급" }] }), chart("한 점 선", { chartType: "line", filters: [{ key: "f", by: "과목", operator: "===", value: "영어" }] }), chart("부드러운 영역", { chartType: "area", smooth: true, categoryField: "학년도", sort: "valueDesc" }),
  ...["bar", "barHorizontal", "pie", "radar", "line"].map((t) => chart(`좁게 ${t}`, { chartType: t, width: 25, valueLabels: "all", unit: "점", height: "small" })), chart("흑백 원", { chartType: "pie", palette: "gray", categoryField: "과목", aggregate: "count", valueLabels: "all" }), chart("표 함께", { showTable: true, unit: "점" }),
  chart("한 줄짜리 기록", { source: "demo//archive//건강", categoryField: "키", series: [{ field: "시력" }] }), chart("평가", { source: "demo//evaluation", categoryField: "학년도", series: [{ field: "1/단위수" }] }),
];

test("그래프: 학생의 실제 숫자", async ({ openAs }) => {
  test.setTimeout(90000); const a = await openAs(ADMIN); const title = unique("그래프 모음"); const form = await create(a, title, CHARTS); await putPerm(a, form, { student: true });
  const s = await openAs(STU); await s.goto(`${HOME}docs`); await s.waitForTimeout(2500); await pickForm(s, title); await s.waitForTimeout(1200);
  for (const c of await look(s)) saw("그래프", c);
  saw("자료 열쇠", await (await s.context().request.get(`${API}/docs/data?form=${form._id}`)).text().then((t) => t.slice(0, 200)));
  saw("범례 색 인쇄", await s.evaluate(() => { const e = document.querySelector("[class*=chart_swatch]"); if (!e) return "없음"; const c = getComputedStyle(e); return [c.backgroundColor, c.printColorAdjust ?? c.webkitPrintColorAdjust]; }));
  // 마우스를 올린 설명 상자
  for (const i of [0, 2, 5, 7]) { const box = s.locator("[class*=chart_box] svg").nth(i); await box.scrollIntoViewIfNeeded(); const b = await box.boundingBox(); for (const [fx, fy] of [[0.15, 0.6], [0.5, 0.35], [0.95, 0.6]]) { await s.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await s.waitForTimeout(60); saw(`설명 상자 ${i} ${fx}`, await s.evaluate(() => { const t = document.querySelector("[class*=chart_tooltip__], [class*=chart_tooltip]"); if (!t) return "안 뜸"; const r = t.getBoundingClientRect(); return `${t.innerText.replace(/\n+/g, " ")} 왼${Math.round(r.left)} 오${Math.round(r.right)} 화면${innerWidth}`; })); } }
  await s.emulateMedia({ media: "print" }); await s.waitForTimeout(500); const pdf = (await s.pdf({ format: "A4", printBackground: false })).toString("latin1"); saw("인쇄 쪽수", (pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length);
  await s.emulateMedia({ media: null }); await s.setViewportSize({ width: 390, height: 780 }); await s.waitForTimeout(800); saw("휴대폰 그래프 폭", (await look(s)).slice(0, 8).map((c) => [c.제목, c.폭, c.밖, c.겹침])); saw("휴대폰 넘침", await s.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
});

test("그래프: 설정 칸 눌러 보기", async ({ openAs }) => {
  test.setTimeout(90000); const page = await openAs(ADMIN); dialogs(page, "그래프"); const form = await create(page, unique("그래프 설정"), []); await open(page, form);
  await page.getByRole("button", { name: "아래에 블록 추가" }).first().click(); await page.getByRole("menuitem", { name: "그래프" }).click(); await page.waitForTimeout(600);
  saw("넣은 직후", await look(page)); saw("출처 목록", await page.getByLabel("데이터 출처").locator("option").allInnerTexts());
  await page.getByLabel("데이터 출처").selectOption(SRC); saw("필드 목록", await page.getByLabel("항목으로 쓸 필드").locator("option").allInnerTexts());
  await page.getByLabel("항목으로 쓸 필드").selectOption("과목"); await page.getByLabel("값 1로 쓸 필드").selectOption("점수");
  await page.getByRole("button", { name: /값 추가/ }).click(); await page.getByLabel("값 2로 쓸 필드").selectOption("반평균"); await page.getByLabel("값 2 이름").fill("반 평균");
  await page.getByRole("button", { name: /조건 추가/ }).click(); await page.getByLabel("조건 1 필드").selectOption("학년도"); await page.getByLabel("조건 1 방식").selectOption("!=="); await page.getByLabel("조건 1 값").fill("2024");
  await page.getByLabel("그래프 제목").click(); await page.keyboard.type("성적 그래프X"); await page.keyboard.press("Backspace"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Delete"); saw("제목 지운 뒤", [await page.getByLabel("그래프 제목").inputValue(), (await look(page)).length]);
  await page.getByLabel("값 축 최솟값").click(); await page.keyboard.type("-5.5"); await page.getByLabel("값 축 최댓값").click(); await page.keyboard.type("100"); await page.getByLabel("값 단위").fill("점");
  for (const t of ["가로 막대", "누적 막대", "꺾은선", "영역", "원", "도넛", "방사형", "세로 막대"]) { await page.getByRole("radio", { name: t, exact: true }).click(); await page.waitForTimeout(80); const [c] = await look(page); saw(`예시 ${t}`, [c.글?.slice(0, 120), c.깨짐, c.밖, c.겹침]); }
  await page.keyboard.press("Control+s"); await expect(page.getByText(/저장됨/)).toBeVisible(); const saved = (await read(page, form)).data; saw("저장된 것", saved[0]?.data);
  let steps = 0; const undo = page.getByRole("button", { name: /실행 취소/ }).first(); while (steps < 60 && await undo.isEnabled()) { await undo.click(); steps++; } saw("되돌린 걸음과 남은 그래프", [steps, (await look(page)).length]);
  const redo = page.getByRole("button", { name: /다시 실행/ }).first(); let back = 0; while (back < 60 && await redo.isEnabled()) { await redo.click(); back++; } saw("다시 한 걸음", [back, await page.locator("#editorPage").innerText()]);
  await page.keyboard.press("Control+s"); await page.waitForTimeout(1200); const again = (await read(page, form)).data; saw("되돌렸다 온 것이 같음", JSON.stringify(again[0]?.data) === JSON.stringify(saved[0]?.data) || again[0]?.data);
  await page.getByRole("button", { name: /미리보기/ }).first().click(); await page.waitForTimeout(300); saw("미리보기", (await page.locator("#editorPage").innerText()).slice(0, 200)); await page.getByRole("button", { name: /편집으로/ }).first().click();
  await page.locator("[class*=chart_box]").first().click(); await page.keyboard.press("Control+d"); await page.waitForTimeout(200); saw("복제 뒤", (await look(page)).length); await page.keyboard.press("Delete"); await page.waitForTimeout(200); saw("Delete 뒤", (await look(page)).length);
  await page.reload(); await expect(page.locator("#editorPage")).toBeVisible(); await page.waitForTimeout(800); await page.locator("[class*=chart_box]").first().click(); saw("다시 연 뒤 칸", [await page.getByLabel("데이터 출처").inputValue(), await page.getByLabel("항목으로 쓸 필드").inputValue(), await page.getByLabel("값 2 이름").inputValue()]);
});

test("권한: 누가 무엇을 보나", async ({ openAs }) => {
  test.setTimeout(90000); const a = await openAs(ADMIN); const t0 = unique("권한"); const people = { 교사: TEACH, 학생: STU, 학생2: STU2, 학부모: PARENT }; const pages = {}; for (const [k, v] of Object.entries(people)) pages[k] = await openAs(v);
  const reg = {}; for (const k of ["학생", "학생2"]) { const r = await pages[k].context().request.get(`${API}/users/current`); const j = await r.json(); reg[k] = (j.registrations ?? j.user?.registrations ?? [])[0]?._id; } saw("등록", reg);
  const seen = async (form) => { const out = {}; for (const [k, p] of Object.entries(pages)) { const q = p.context().request; const list = (await (await q.get(`${API}/forms?type=print&archived=false`)).json()).forms ?? []; const one = (await q.get(`${API}/forms/${form._id}`)).status(); const d = reg.학생 ? (await q.get(`${API}/docs/data?form=${form._id}&registration=${reg.학생}`)).status() : "-"; out[k] = `목록${list.some((f) => f._id === form._id) ? "O" : "X"} 양식${one} 이학생자료${d}`; } return out; };
  const form = await create(a, t0, [para("권한 글")]); saw("처음", await seen(form));
  for (const d of [{ student: true }, { student: false, parent: true }, { teacher: false }, { teacher: true, student: false, parent: false }]) { await putPerm(a, form, d); saw(`권한 ${JSON.stringify(d)}`, await seen(form)); }
  const list = (await (await a.context().request.get(`${API}/users?sid=`)).json()); void list;
  for (const [userId, ok] of [["student1", true], ["teacher1", false]]) { await a.context().request.post(`${API}/forms/${form._id}/permission/exceptions`, { data: { user: "000000000000000000000001", userId, userName: userId, isAllowed: ok } }); } saw("예외 학생 허용, 교사 차단", await seen(form));
  await putPerm(a, form, { student: true }); saw("역할을 켠 뒤 예외 남음", (await read(a, form)).permissionView);
  for (const [k, p] of Object.entries(pages)) { const r = await p.context().request.put(`${API}/forms/${form._id}/permission`, { data: { student: true } }); const u = await p.context().request.put(`${API}/forms/${form._id}`, { data: { title: "바꿈", data: [] } }); saw(`${k}가 고치기`, [r.status(), u.status()]); }
  const other = await create(a, unique("강의 양식"), [para("x")], "syllabus"); saw("강의계획서 양식 읽기", await seen(other));
});

const badge = (page, text) => page.evaluate((t) => { const e = [...document.querySelectorAll("span")].filter((x) => x.innerText.trim() === t).pop(); if (!e) return "없음"; const bg = (x) => { while (x) { const c = getComputedStyle(x).backgroundColor; if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c; x = x.parentElement; } return "흰"; }; return { 글색: getComputedStyle(e).color, 제바탕: getComputedStyle(e).backgroundColor, 보이는바탕: bg(e) }; }, text);

test("권한: 화면에서 고치기", async ({ openAs }) => {
  test.setTimeout(90000); const page = await openAs(ADMIN); dialogs(page, "권한"); const title = unique("권한 화면"); const form = await create(page, title, [para("가")]);
  await page.goto(`${HOME}admin/forms#출력`); const row = page.getByRole("row", { name: new RegExp(title) }); const rowish = (await row.count()) ? row : page.locator("tr,[class*=row]").filter({ hasText: title }).last(); await expect(page.getByText(title)).toBeVisible();
  await rowish.getByText("권한", { exact: true }).click(); await page.waitForTimeout(600); await page.getByRole("button", { name: "학생", exact: true }).click(); await page.waitForTimeout(300);
  const box = page.getByPlaceholder("사용자 검색").last(); saw("찾는 칸", await page.locator("input").evaluateAll((l) => l.map((x) => x.placeholder))); const find = (await box.count()) ? box : page.locator("[class*=popup] input[type=text]").last();
  await find.click(); await page.keyboard.type("이학생"); await page.keyboard.press("Enter"); await page.waitForTimeout(500); saw("허용 표시", await badge(page, "허용")); await page.getByText("허용", { exact: true }).last().click(); await page.waitForTimeout(400); saw("차단 표시", [await badge(page, "차단"), await badge(page, "거부")]);
  saw("저장된 권한", (await read(page, form)).permissionView); await page.getByText("삭제", { exact: true }).last().click(); await page.waitForTimeout(400); saw("지운 뒤", (await read(page, form)).permissionView);
  // 편집기 안의 양식 설정
  await open(page, form); await page.locator('#editorPage [contenteditable="true"]').first().click(); await page.keyboard.press("End"); await page.keyboard.insertText("고친 글"); await page.getByRole("button", { name: /양식 설정|설정/ }).last().click(); await page.waitForTimeout(400); saw("설정 창", (await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"));
  await page.getByRole("button", { name: "권한", exact: true }).click(); saw("편집기 권한 켜짐", await page.locator("[aria-pressed]").evaluateAll((l) => l.map((x) => [x.innerText, x.getAttribute("aria-pressed")]))); await page.getByRole("button", { name: "학부모", exact: true }).click(); await page.waitForTimeout(400);
  await page.getByPlaceholder("사용자 검색").last().click(); await page.keyboard.type("김교사"); await page.keyboard.press("Enter"); await page.waitForTimeout(400); saw("편집기 허용 표시", await badge(page, "허용")); await page.getByText("허용", { exact: true }).last().click(); await page.waitForTimeout(300); saw("편집기 차단 표시", await badge(page, "차단"));
  await page.keyboard.press("Escape"); await page.waitForTimeout(200); saw("Esc 뒤 창", await page.getByText("기본 권한").count()); if (await page.getByText("기본 권한").count()) await page.locator("[class*=popup] [class*=close]").last().click().catch((e) => saw("닫기 못 함", e.message.slice(0, 100)));
  await page.keyboard.press("Control+s"); await page.waitForTimeout(1500); const f = await read(page, form); saw("저장 뒤", [f.data[0].data.text, f.permissionView]);
});

test("편집기 설정의 복사와 보관", async ({ openAs }) => {
  const page = await openAs(ADMIN); dialogs(page, "설정"); const title = unique("설정 복사"); const form = await create(page, title, [para("가")]); await open(page, form);
  await page.locator('#editorPage [contenteditable="true"]').first().click(); await page.keyboard.press("End"); await page.keyboard.insertText("저장 안 한 글"); await page.getByRole("button", { name: /양식 설정|설정/ }).last().click(); await page.getByRole("button", { name: "복사", exact: true }).last().click(); await page.waitForTimeout(1500); saw("복사 뒤 주소", page.url());
  const { forms } = await (await page.context().request.get(`${API}/forms?type=print`)).json(); for (const f of forms.filter((x) => x.title.includes(title))) saw("남은 양식", [f.title, (await read(page, f)).data[0].data.text]);
});

test("발급 설정 창", async ({ openAs }) => {
  test.setTimeout(60000); const page = await openAs(ADMIN); dialogs(page, "발급"); const title = unique("발급 화면"); const form = await create(page, title, [para("가")]); await page.goto(`${HOME}admin/forms#출력`); await expect(page.getByText(title)).toBeVisible();
  const openIt = async () => { await page.locator("tr,[class*=row]").filter({ hasText: title }).last().getByText("발급", { exact: true }).click(); await page.waitForTimeout(500); }; await openIt(); saw("창", (await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"));
  const sw = page.locator("[class*=popup] [role=switch], [class*=popup] input[type=checkbox]"); saw("스위치", await sw.evaluateAll((l) => l.map((x) => [x.getAttribute("aria-label"), x.checked ?? x.getAttribute("aria-checked")])));
  const req = page.getByLabel(/신청/).first(); await req.click({ force: true }); await page.waitForTimeout(200); await page.getByRole("button", { name: "지정", exact: true }).or(page.getByRole("radio", { name: "지정", exact: true })).first().click(); await page.waitForTimeout(200); saw("지정 고른 뒤", (await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"));
  await page.getByRole("button", { name: "저장", exact: true }).last().click(); await page.waitForTimeout(600); saw("사람 없이 저장 뒤 창", await page.getByLabel(/신청/).count());
  await req.click({ force: true }); await page.waitForTimeout(200); await page.getByRole("button", { name: "저장", exact: true }).last().click(); await page.waitForTimeout(800); saw("신청을 끄고 저장 뒤 창", await page.getByLabel(/신청/).count()); saw("저장된 발급", (await read(page, form)).issue ?? "없음");
});

const korean = (page) => page.evaluate(() => { const has = /[가-힣]/; const out = new Set(); const shown = (e) => e.getClientRects().length > 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (has.test(w.currentNode.data) && e && !/SCRIPT|STYLE/.test(e.tagName) && (shown(e) || e.tagName === "OPTION")) out.add(w.currentNode.data.trim().slice(0, 50)); } document.querySelectorAll("*").forEach((e) => { if (shown(e)) for (const a of ["aria-label", "title", "placeholder", "alt"]) { const v = e.getAttribute(a); if (v && has.test(v)) out.add(`${a}=${v.slice(0, 50)}`); } }); return [...out]; });
const cut = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && e.innerText.trim() && getComputedStyle(e).overflowX !== "visible" && e.children.length < 3).map((e) => `${e.tagName}:${e.innerText.trim().slice(0, 40)} ${e.clientWidth}<${e.scrollWidth}`).slice(0, 15), sel);

test("영어: 양식 목록과 창들", async ({ openAs }) => {
  test.setTimeout(90000); const page = await openAs(ADMIN_EN); dialogs(page, "영어"); const title = `English form ${Date.now().toString(36)}`; const form = await create(page, title, [para("Hello")]); void form;
  for (const h of ["출력", "전체", "보관됨", "시간표", "강의계획서"]) { await page.goto(`${HOME}admin/forms#${h}`); await page.reload(); await page.waitForTimeout(1500); saw(`목록 ${h}`, await korean(page)); saw(`목록 잘린 글 ${h}`, await cut(page, "button,th,td,span,div")); }
  await page.goto(`${HOME}admin/forms#출력`); await page.reload(); await expect(page.getByText(title)).toBeVisible(); const row = () => page.locator("tr,[class*=row]").filter({ hasText: title }).last(); saw("줄 단추", (await row().innerText()).replace(/\n+/g, "/"));
  for (const name of [/^Permissions?$/, /^Issue/]) { const b = row().getByText(name).first(); if (!(await b.count())) { saw("단추 없음", String(name)); continue; } await b.click(); await page.waitForTimeout(800); saw(`창 ${name}`, [(await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"), await korean(page), await cut(page, "[class*=popup] *")]); if (String(name).includes("Issue")) { await page.getByLabel(/request/i).first().click({ force: true }).catch((e) => saw("신청 못 누름", e.message.slice(0, 80))); await page.waitForTimeout(300); saw("신청 켠 창", [(await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"), await page.locator("[class*=popup] input").evaluateAll((l) => l.map((x) => x.value)), await korean(page)]); } await page.goto(`${HOME}admin/forms#출력`); await page.reload(); await page.waitForTimeout(1200); }
  await page.getByRole("button", { name: /New|Add|Create/ }).first().click().catch((e) => saw("새로 못 누름", e.message.slice(0, 80))); await page.waitForTimeout(500); saw("새로 만들기", await korean(page));
});

test("영어: 편집기", async ({ openAs }) => {
  test.setTimeout(120000); const page = await openAs(ADMIN_EN); dialogs(page, "영어 편집기"); const c = (type, data = {}) => ({ id: id(), type, data }); const table = { id: id(), type: "table", data: { columns: [1, 1, 1, 1], table: [[c("paragraph", { text: "A" }), c("input"), c("checkbox"), c("select", { options: [{ text: "x", value: "x" }] })], [c("time"), c("timeRange"), c("data"), c("paragraph", { text: "B" })]] } };
  const form = await create(page, `English editor ${Date.now().toString(36)}`, [para("Hello"), table, { id: id(), type: "divider", data: {} }, { id: id(), type: "image", data: { src: "", alt: "", width: 100, alignment: "center", placed: true } }, chart("Chart", { series: [{ field: "점수" }, { field: "반평균" }] })]); await open(page, form); await page.waitForTimeout(1200);
  saw("처음", await korean(page)); await page.locator('#editorPage [contenteditable="true"]').first().click(); await page.waitForTimeout(300); saw("글 블록", await korean(page)); saw("글 블록 잘림", await cut(page, "[class*=sidebar] *"));
  const cells = page.locator("#editorPage td"); for (let i = 0; i < await cells.count(); i++) { await cells.nth(i).click({ position: { x: 4, y: 4 } }).catch(() => {}); await page.waitForTimeout(200); saw(`칸 ${i}`, await korean(page)); saw(`칸 ${i} 잘림`, await cut(page, "[class*=sidebar] *")); }
  await cells.first().click(); for (const name of [/Connect data/i, /Data options/i]) { const b = page.getByRole("button", { name }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(600); saw(`자료 창 ${name}`, [(await page.locator("body").innerText()).replace(/\n+/g, "/").slice(-900), await korean(page)]); await page.keyboard.press("Escape"); } else saw("단추 없음", String(name)); }
  await page.goto(page.url()); await page.waitForTimeout(1500); await page.locator("[class*=chart_box]").first().click(); await page.waitForTimeout(500); saw("그래프 패널", await korean(page)); saw("그래프 패널 글", (await page.locator("[class*=chart_panel]").innerText()).replace(/\n+/g, "/")); saw("그래프 패널 잘림", await cut(page, "[class*=chart_panel] *")); saw("그래프 영어", await look(page));
  for (const t of ["Radar", "Donut", "Line"]) { await page.getByRole("radio", { name: t, exact: true }).click(); await page.waitForTimeout(150); saw(`그래프 ${t}`, await korean(page)); }
  await page.getByRole("button", { name: /condition/i }).last().click(); await page.waitForTimeout(200); saw("조건 넣은 뒤 잘림", await cut(page, "[class*=chart_panel] *")); await page.keyboard.press("Control+s"); await page.waitForTimeout(1500); saw("저장 표시", await page.getByRole("status").allInnerTexts());
  const buttons = await page.locator("[class*=header] button").evaluateAll((l) => l.map((x) => x.getAttribute("aria-label") || x.innerText)); saw("머리 단추", buttons); await page.getByRole("button", { name: /settings/i }).first().click(); await page.waitForTimeout(600); saw("설정", [(await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"), await korean(page)]); await page.getByRole("button", { name: "Permissions", exact: true }).click(); await page.waitForTimeout(300); saw("설정 권한", [(await page.locator("[class*=popup]").last().innerText()).replace(/\n+/g, "/"), await korean(page)]);
});

test("영어: 함께 고치기, 오류, 미리보기", async ({ openAs }) => {
  test.setTimeout(60000); const one = await openAs(ADMIN_EN); dialogs(one, "영어 겹침"); const form = await create(one, `Conflict ${Date.now().toString(36)}`, [para("A")]); await open(one, form); const two = await openAs(ADMIN); await open(two, form);
  await two.locator('#editorPage [contenteditable="true"]').first().click(); await two.keyboard.insertText("둘"); await two.keyboard.press("Control+s"); await two.waitForTimeout(1200); await one.locator('#editorPage [contenteditable="true"]').first().click(); await one.keyboard.insertText("one"); await one.keyboard.press("Control+s"); await one.waitForTimeout(1200); saw("겹침 창", [(await one.locator("[class*=popup]").last().innerText().catch(() => "없음")).replace(/\n+/g, "/"), await korean(one)]);
  await one.getByRole("button", { name: /copy/i }).last().click().catch((e) => saw("사본 못 누름", e.message.slice(0, 80))); await one.waitForTimeout(1500); saw("사본", [one.url().slice(-26), await korean(one)]);
  await one.getByRole("button", { name: /Preview/ }).first().click(); await one.waitForTimeout(300); saw("미리보기", await korean(one)); saw("제목 지우기", "시작"); await one.goto(`${HOME}admin/forms/000000000000000000000000`); await one.waitForTimeout(1500); saw("없는 양식", [(await one.locator("body").innerText()).replace(/\n+/g, "/").slice(0, 300), await korean(one)]);
});

test("영어: 문서 화면", async ({ openAs }) => {
  test.setTimeout(90000); const a = await openAs(ADMIN_EN); const title = `Docs ${Date.now().toString(36)}`; const field = (k) => ({ id: id(), type: "paragraph", data: { text: k } }); const form = await create(a, title, [field("Hello"), chart("Scores", { series: [{ field: "점수" }], valueLabels: "all" }), chart("Empty", { categoryField: "", series: [] })]); await putPerm(a, form, { student: true });
  saw("발급 설정", (await a.context().request.put(`${API}/forms/${form._id}/issue`, { data: { view: "both", request: true, direct: true, print: true, approvalLine: { steps: [{ label: "", mode: "pick" }], circulation: { mode: "off", users: [] } } } })).status());
  for (const [k, v] of [["학생", STU_EN], ["교사", TEACH_EN], ["관리자", ADMIN_EN]]) { const p = await openAs(v); dialogs(p, `영어 ${k}`); await p.goto(`${HOME}docs`); await p.waitForTimeout(2500); await pickForm(p, title).catch((e) => saw("양식 못 고름", e.message.slice(0, 80))); saw(`문서 ${k}`, [(await p.locator("#content, main, body").first().innerText()).replace(/\n+/g, "/").slice(0, 400), await korean(p)]); const r = p.getByRole("button", { name: /^Request/ }).first(); if (await r.count()) { await r.click(); await p.waitForTimeout(600); saw(`신청 창 ${k}`, [(await p.locator("[class*=popup],[role=dialog]").last().innerText().catch(() => "")).replace(/\n+/g, "/"), await korean(p)]); } }
});
