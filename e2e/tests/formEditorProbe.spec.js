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

test("글 쓰기", async ({ openAs }) => {
  const { page, read, shot, save, text } = await make(openAs, [para("첫 글")]);
  await editable(page).click(); await page.keyboard.press("End");
  await page.keyboard.insertText(" 이어 쓰기"); await page.keyboard.press("Enter"); await page.keyboard.insertText("둘째 줄");
  await page.keyboard.press("Shift+Home"); await page.getByTitle("굵게 (Ctrl+B)").click();
  await shot("write"); await save(); saw("글 저장", (await read()).data[0].data.text);
  await page.reload(); await expect(page.locator("#editorPage")).toContainText("둘째 줄"); saw("새로 고친 글", await text());
});
test("한글을 쓰는 중에 Ctrl+S (두 번)", async ({ openAs }) => {
  const { page, read } = await make(openAs, [para("가")]);
  const cdp = await page.context().newCDPSession(page);
  await editable(page).click(); await page.keyboard.press("End");
  await cdp.send("Input.imeSetComposition", { text: "나", selectionStart: 1, selectionEnd: 1 });
  await page.keyboard.press(`${MOD}+s`); await page.waitForTimeout(1500);
  await page.keyboard.insertText("다"); saw("이어 쓴 화면", await page.locator("#editorPage").innerText()); saw("쓰는 중 저장", (await read()).data[0].data.text); saw("화면", await page.getByRole("status").first().innerText().catch(() => ""));
});
test("한글 자판의 단축키", async ({ openAs }) => {
  const { page, read } = await make(openAs, [para("가")]);
  await editable(page).click(); await page.keyboard.press("End"); await page.keyboard.insertText("나");
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ㄴ", code: "KeyS", ctrlKey: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(1200); saw("key=ㄴ 저장", (await read()).data[0].data.text);
});
test("되돌린 뒤 쓰고 다시 실행", async ({ openAs }) => {
  const { page, text } = await make(openAs, [para("가")]);
  await editable(page).click(); await page.keyboard.press("End"); await page.keyboard.insertText("나"); await page.keyboard.press("Escape");
  await page.keyboard.press(`${MOD}+z`); saw("되돌림", await text());
  await editable(page).click(); await page.keyboard.press("End"); await page.keyboard.insertText("새 글"); saw("새로 씀", await text());
  await page.keyboard.press(`${MOD}+Shift+z`); await page.waitForTimeout(300); saw("다시 실행 뒤", await text());
});
test("표 칸 옮기며 쓰기", async ({ openAs }) => {
  const { page, read, shot, save } = await make(openAs, [tab([[cell("가"), cell("나")], [cell("다<br>라마"), cell("바")]])]);
  await editable(page, 0).click(); await page.keyboard.press("End"); await page.keyboard.insertText("1");
  await page.keyboard.press("Tab"); await page.waitForTimeout(80); await page.keyboard.press("End"); await page.keyboard.insertText("2");
  const box = await editable(page, 2).boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6); await page.waitForTimeout(80);
  await page.keyboard.press("End"); await page.keyboard.insertText("3");
  await page.keyboard.press("ArrowUp"); await page.waitForTimeout(80); await page.keyboard.press("End"); await page.keyboard.insertText("4");
  await page.keyboard.press("ArrowUp"); await page.waitForTimeout(80); await page.keyboard.insertText("5");
  await shot("cells"); await save(); saw("칸 글", (await read()).data[0].data.table.map((r) => r.map((c) => c.data.text)));
});
test("칸 끌어 고르고 합치기, 줄 넣기", async ({ openAs }) => {
  const rows = [0, 1, 2].map((r) => [0, 1, 2].map((c) => cell(`${r}${c}`)));
  const { page, read, shot, save } = await make(openAs, [tab(rows)]);
  const at = async (r, c) => { const b = await page.locator("#editorPage tr").nth(r).locator("td").nth(c).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await page.mouse.move(...(await at(1, 1))); await page.mouse.down(); await page.mouse.move(...(await at(0, 1)), { steps: 5 }); await page.mouse.move(...(await at(0, 0)), { steps: 5 }); await page.mouse.up();
  await shot("range");
  const spans = page.locator('input[type="number"][min="1"]:not([max])'); saw("합치기 칸 수", await spans.count());
  await spans.nth(0).fill("2"); await spans.nth(1).fill("2"); await shot("merged");
  saw("합친 뒤", (await read()).title && (await page.locator("#editorPage tr").evaluateAll((trs) => trs.map((tr) => [...tr.cells].map((c) => `${c.innerText.trim()}(${c.rowSpan}x${c.colSpan})`)))));
  await page.keyboard.press("Escape"); await save(); saw("저장한 합침", (await read()).data[0].data.table.map((r) => r.map((c) => [c.rowSpan ?? 1, c.colSpan ?? 1].join("x"))));
});
test("다른 표로 끌기", async ({ openAs }) => {
  const { page, shot } = await make(openAs, [tab([[cell("가")], [cell("나")]]), tab([[cell("1")], [cell("2")], [cell("3")], [cell("4")]])]);
  const a = await editable(page, 0).boundingBox(), z = await editable(page, 5).boundingBox();
  await page.mouse.move(a.x + 20, a.y + 8); await page.mouse.down(); await page.mouse.move(z.x + 20, z.y + 8, { steps: 15 }); await page.mouse.up(); await shot("crossdrag");
  saw("다른 표로 끈 뒤 고른 칸", await page.locator("#editorPage [class*=selected_cell]").count());
  const w = page.locator('#editorPage table').first(); saw("첫 표", await w.innerText());
});
test("칸 안 글 일부 고르기", async ({ openAs }) => {
  const { page } = await make(openAs, [tab([[cell("가나다라마바사아자차"), cell("나")]])]);
  const b = await page.locator("#editorPage td p").first().boundingBox();
  await page.mouse.move(b.x + 3, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 60, b.y + b.height / 2, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150);
  saw("칸 안에서 고른 글", await page.evaluate(() => String(window.getSelection())));
});
test("시간 칸과 선택 칸의 자판", async ({ openAs }) => {
  const { page, read, save } = await make(openAs, [tab([[cell("09:00", { type: "time" }), cell("나")], [cell("가", { type: "select", options: [{ id: "1", text: "가", value: "가" }, { id: "2", text: "나", value: "나" }] }), cell("끝")]])]);
  await page.locator('#editorPage input[type="time"]').click({ position: { x: 12, y: 8 } }); await page.waitForTimeout(100); await page.keyboard.press("ArrowUp"); await page.waitForTimeout(100);
  saw("시간 칸 위 화살표", await page.locator('#editorPage input[type="time"]').inputValue());
  await page.locator('#editorPage input[type="time"]').click({ position: { x: 12, y: 8 } }); await page.waitForTimeout(100); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(100);
  saw("오른쪽 화살표 뒤 커서", await page.evaluate(() => document.activeElement.tagName + "/" + document.activeElement.type));
  await page.locator("#editorPage select").focus(); await page.locator("#editorPage td").nth(2).dispatchEvent("mousedown"); await page.locator("#editorPage select").focus(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(100);
  saw("선택 칸 아래 화살표", await page.locator("#editorPage select").inputValue());
});
test("체크 칸 되돌리기", async ({ openAs }) => {
  const { page } = await make(openAs, [tab([[cell("", { type: "checkbox" }), cell("나")]])]);
  const box = page.locator('#editorPage input[type="checkbox"]'); await box.click(); await page.getByRole("button", { name: "실행 취소" }).click(); await page.waitForTimeout(150);
  saw("되돌린 뒤 화면의 체크", await box.isChecked());
  await page.getByRole("button", { name: "미리보기" }).click(); await box.click(); await page.waitForTimeout(150);
  saw("미리보기에서 누른 뒤 상태", await page.getByText("저장 안 된 변경 있음").count());
});
test("붙여넣기", async ({ openAs }) => {
  const { page, read, save, shot } = await make(openAs, [para("앞"), tab([[cell("가"), cell("나")]])]);
  const paste = (html, text) => page.evaluate(([h, t]) => { const d = new DataTransfer(); if (h) d.setData("text/html", h); d.setData("text/plain", t); document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }, [html, text]);
  await editable(page, 0).click(); await page.keyboard.press("End"); await paste("", "하나\n둘\n\n셋");
  await editable(page, 1).click(); await page.waitForTimeout(80); await page.keyboard.press("End"); await paste("<table><tr><td>엑</td><td>셀</td></tr><tr><td>표</td><td>글</td></tr></table>", "엑\t셀\n표\t글");
  await editable(page, 2).click(); await page.waitForTimeout(80); await page.keyboard.press("End"); await paste('<p style="text-align:center"><b>굵은</b> <a href="https://a.b">링크</a></p><ul><li>목록1</li><li>목록2</li></ul>', "굵은 링크");
  await shot("paste"); await save(); const f = await read(); saw("붙인 문단", f.data[0].data.text); saw("붙인 칸", f.data[1].data.table[0].map((c) => c.data.text));
});
test("블록 더하고 지우고 옮기기", async ({ openAs }) => {
  const { page, shot, read, save } = await make(openAs, [para("가"), tab([[cell("a")], [cell("b")], [cell("c")]]), para("나")]);
  await page.locator("#editorPage td").nth(2).click(); await page.waitForTimeout(100);
  await page.getByRole("button", { name: "아래에 블록 추가" }).last().click(); await page.getByRole("menuitem", { name: "구분선" }).click(); await page.waitForTimeout(100);
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("Delete"); await page.waitForTimeout(150);
  await shot("added"); await save(); saw("구분선 넣고 Delete", (await read()).data.map((b) => b.type));
});
test("그림 넣기: 큰 사진", async ({ openAs }) => {
  const { page, read, save } = await make(openAs, [para("가"), { id: "img1", type: "image", data: { src: "", width: 50, alignment: "center", placed: true } }, tab([[cell("가"), cell("나")]])]);
  const photo = async (type) => Buffer.from(await page.evaluate(async (t) => { const c = document.createElement("canvas"); c.width = 3000; c.height = 2200; const x = c.getContext("2d"); const d = x.createImageData(3000, 2200); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? (t === "clear" && i < 4000 ? 0 : 255) : (Math.random() * 256) | 0; x.putImageData(d, 0, 0); return c.toDataURL("image/png").split(",")[1]; }, type), "base64");
  const big = await photo("photo"); saw("사진 크기 MB", +(big.length / 1048576).toFixed(1));
  await page.locator('#editorPage input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: big }); await expect(page.locator("#editorPage img")).toBeVisible({ timeout: 15000 }); await save();
  const src = (await read()).data[1].data.src; saw("담긴 사진", { type: src.slice(0, 22), mb: +(src.length / 1048576).toFixed(2) });
  saw("담긴 크기", await page.locator("#editorPage img").evaluate((i) => [i.naturalWidth, i.naturalHeight]));
});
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
