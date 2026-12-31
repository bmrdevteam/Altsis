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
test("한글을 쓰는 중에 Ctrl+S", async ({ openAs }) => {
  const { page, read } = await make(openAs, [para("가")]);
  const cdp = await page.context().newCDPSession(page);
  await editable(page).click(); await page.keyboard.press("End");
  await cdp.send("Input.imeSetComposition", { text: "나", selectionStart: 1, selectionEnd: 1 });
  await page.keyboard.press(`${MOD}+s`); await page.waitForTimeout(1500);
  saw("쓰는 중 저장", (await read()).data[0].data.text); saw("화면", await page.getByRole("status").first().innerText().catch(() => ""));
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
test("그림 넣기: 8MB", async ({ openAs }) => {
  const { page, read, shot } = await make(openAs, [para("가"), { id: "img1", type: "image", data: { src: "", width: 50, alignment: "center", placed: true } }]);
  const messages = []; page.on("dialog", (d) => { messages.push(d.message()); d.accept(); });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('#editorPage input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.concat([png, Buffer.alloc(8 * 1024 * 1024)]) });
  await page.waitForTimeout(1500); await page.keyboard.press(`${MOD}+s`); await page.waitForTimeout(4000); await shot("bigimage");
  saw("8MB 그림 저장", { dialog: messages, saved: !!(await read()).data[1].data.src, status: await page.getByRole("status").first().innerText() });
});
test("함께 고치기", async ({ openAs }) => {
  const one = await make(openAs, [para("가")]); const other = await openAs(ADMIN);
  await other.goto(`${HOME}admin/forms/${one.form._id}`); await expect(other.locator("#editorPage")).toBeVisible();
  await editable(other).click(); await other.keyboard.press("End"); await other.keyboard.insertText("둘째 사람"); await other.keyboard.press(`${MOD}+s`); await expect(other.getByText(/저장됨/)).toBeVisible();
  await editable(one.page).click(); await one.page.keyboard.press("End"); await one.page.keyboard.insertText("첫 사람"); await one.page.keyboard.press(`${MOD}+s`);
  await expect(one.page.getByText(/먼저 저장했어요/)).toBeVisible(); await one.shot("conflict");
  await one.page.getByRole("button", { name: "사본으로 저장" }).click(); await one.page.waitForURL((u) => !u.pathname.endsWith(one.form._id)); await expect(one.page.locator("#editorPage")).toContainText("첫 사람"); await one.shot("copy");
  saw("원본", (await one.read()).data[0].data.text); saw("사본 제목", await one.page.locator("header, [class*=title]").first().innerText().catch(() => ""));
});
test("휴대폰 폭", async ({ openAs }) => {
  const { page, shot } = await make(openAs, [para("휴대폰 글"), tab([[cell("가나다"), cell("라마바"), cell("사아자")], [cell("1"), cell("2"), cell("3")]])]);
  await page.setViewportSize({ width: 390, height: 780 }); await page.reload(); await expect(page.locator("#editorPage")).toBeVisible(); await shot("mobile");
  await page.locator("#editorPage td").first().click(); await page.waitForTimeout(150); await shot("mobile-cell");
  saw("휴대폰 가로 넘침", await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await page.getByRole("button", { name: "사이드바 열기" }).click().catch(() => saw("휴대폰 사이드바", "단추 못 누름")); await page.waitForTimeout(300); await shot("mobile-side");
});
test("문서로 보고 인쇄하기", async ({ openAs }) => {
  const rows = [[cell("구분", { isHeader: true, backgroundColor: "#f5f5f5" }), cell("내용", { isHeader: true, colSpan: 2, backgroundColor: "#dbeafe" }), cell("가려짐")], [cell("세로", { rowSpan: 2 }), cell("A &amp; B"), cell("줄1<br>줄2")], [cell("가려짐"), cell("<strong>굵게</strong>"), cell("끝")]];
  const many = Array.from({ length: 45 }, (_, i) => [cell(`${i + 1}`), cell(`내용 ${i + 1}`)]);
  const blocks = [para("재학 증명서", { fontSize: "28px", textAlign: "center", fontWeight: 700 }), tab(rows), { id: "d1", type: "divider", data: {} }, tab(many, { width: 50 }), { id: "ch", type: "chart", data: { chartType: "bar", source: "", categoryField: "", series: [] } }, para("끝 글")];
  const { page, form, shot } = await make(openAs, blocks, "print");
  await shot("print-editor"); await page.getByRole("button", { name: "미리보기" }).click(); await page.waitForTimeout(300); await shot("print-preview");
  const sets = await page.context().request.put(`${API}/forms/${form._id}/permission`, { data: { student: true } }); saw("권한", sets.status());
  const student = await openAs({ ...TEACHER, userId: "student1", password: "Student1!" }).catch((e) => { saw("학생 로그인", e.message.slice(0, 80)); return null; });
  const doc = student ?? page; await doc.goto(`${HOME}docs`); await doc.waitForTimeout(3000); await doc.screenshot({ path: "test-results/shots/doc.png", fullPage: true });
  await doc.pdf({ path: "test-results/shots/doc.pdf", format: "A4" });
});
test("저장 안 하고 나가기", async ({ openAs }) => {
  const { page } = await make(openAs, [para("가")]); const messages = [];
  page.on("dialog", (d) => { messages.push(d.message()); d.dismiss(); });
  await editable(page).click(); await page.keyboard.insertText("쓰던 글"); await page.getByRole("button", { name: "양식 목록으로" }).click(); await page.waitForTimeout(500);
  saw("나가기 물음", { messages, still: page.url().includes("/admin/forms/") });
});
test("기록 올리기", async () => { await new Promise((r) => setTimeout(r, 100)); test.info().attach; throw new Error("그림 파일을 남기려고 일부러 실패시킨다"); });
