/** 한 번 보는 시험: 가짜 마이크에 합성 음성을 넣어 네 곳에서 말로 써 본다. 합치지 않는다. */
import { expect, HOME, OTHER_TEACHER, TEACHER, test, unique } from "./screen.js";

const API = "http://localhost:8080/api";
const MINUTES = { agenda: ["겨울 캠프 일정"], decisions: ["버스는 두 대를 빌리기"], todos: [{ task: "안내문 보내기", who: "", due: "금요일" }] };
const WIDTHS = { pc: { width: 1280, height: 800 }, phone: { width: 390, height: 780 } };

/** 사진을 내려받을 수 없어 배치를 글로 남긴다: 잘림, 가려짐, 작은 단추, 좌우로 넘침 */
const layout = async (page, name) => {
  await page.screenshot({ path: `test-results/shots/${name}.png` });
  const seen = await page.evaluate(() => {
    const wide = document.documentElement.clientWidth;
    const out = [];
    const rows = new Set();
    document.querySelectorAll('[class*="voice_"]').forEach((el) => {
      if (el.parentElement.closest('[class*="voice_"]')) return;
      rows.add(el);
    });
    rows.forEach((row) => {
      [row, ...row.querySelectorAll("button, span, progress, canvas, svg[class]")].forEach((el) => {
        const r = el.getBoundingClientRect();
        const mid = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const bad = [];
        if (r.x < 0 || r.right > wide) bad.push("화면 밖");
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth) bad.push("글 잘림");
        if (!mid || !(el.contains(mid) || mid.contains(el))) bad.push("가려짐");
        const around = el.parentElement.getBoundingClientRect();
        if (el !== row && (r.right > around.right + 1 || r.x < around.x - 1)) bad.push("칸 밖");
        out.push(`${el.tagName.toLowerCase()}「${(el.getAttribute("aria-label") || el.textContent || "").slice(0, 24)}」 ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} ${getComputedStyle(el).color} ${bad.join("/")}`);
      });
    });
    return { wide, scroll: document.documentElement.scrollWidth, coarse: matchMedia("(pointer: coarse)").matches, out };
  });
  console.log(`배치 ${name} 폭 ${seen.wide}/${seen.scroll} 손가락 ${seen.coarse}\n  ${seen.out.join("\n  ")}`);
};
const ready = async (page) => {
  page.on("console", (m) => m.type() === "error" && !m.text().includes("ERR_FAILED") && console.log("콘솔", m.text().slice(0, 300)));
  await page.route("**/api/ai/voice-minutes", async (route) => {
    console.log("보낸 글", JSON.stringify(route.request().postDataJSON()).slice(0, 400));
    await route.fulfill({ json: MINUTES, headers: { "access-control-allow-origin": "http://localhost:3030", "access-control-allow-credentials": "true" } });
  });
};
const openBoard = async (page) => {
  await page.goto(`${HOME}boards`);
  await page.getByRole("button", { name: /^교무보드/ }).click();
};
/** 입력칸에 말하고 마친 글이 남는지 본다. 보내는 것은 사람이 한다 */
const speak = async (page, scope, name) => {
  await layout(page, `${name}-0`);
  const from = Date.now();
  await scope.getByRole("button", { name: "말로 쓰기" }).last().click();
  const field = scope.locator("textarea:visible").last();
  await expect(field).toHaveValue(/캠프/, { timeout: 90_000 });
  console.log(name, "첫 글까지", Date.now() - from, "ms");
  await layout(page, `${name}-1`);
  await scope.getByRole("button", { name: "마침" }).click();
  await expect(scope.getByRole("button", { name: "말로 쓰기" }).last()).toBeVisible();
  console.log(name, await field.inputValue());
  await expect(field).toHaveValue(/캠프/);
  await expect(field).toBeEditable();
  await layout(page, `${name}-2`);
};

for (const [size, viewport] of Object.entries(WIDTHS)) {
  test.describe(size, () => {
    test.use(size === "phone" ? { isMobile: true, hasTouch: true, viewport: WIDTHS.pc } : { viewport: WIDTHS.pc });

    test.skip(`문서 ${size}`, async ({ openAs }) => {
      const page = await openAs(TEACHER);
      await ready(page);
      await openBoard(page);
      await page.locator("#content").getByText("문서", { exact: true }).click();
      await page.getByRole("button", { name: "새 문서" }).click();
      await page.getByRole("menuitem", { name: "문서", exact: true }).click();
      await page.setViewportSize(viewport);
      await page.getByRole("textbox", { name: "제목" }).fill(unique("말로 쓴 문서"));
      const body = page.locator('#content [contenteditable="true"]');
      await body.click();
      const from = Date.now();
      await page.getByRole("button", { name: "말로 쓰기" }).click();
      await page.waitForTimeout(300);
      await layout(page, `문서-${size}-받는중`);
      await expect(body).toContainText("캠프", { timeout: 90_000 });
      console.log(size, "첫 글까지", Date.now() - from, "ms");
      await layout(page, `문서-${size}-듣는중`);
      await expect(body).toContainText("빌리기로", { timeout: 60_000 });
      await page.getByRole("button", { name: "멈춤" }).click();
      await expect(page.getByRole("button", { name: "이어 말하기" })).toBeVisible();
      await layout(page, `문서-${size}-멈춤`);
      await page.getByRole("button", { name: "마침" }).click();
      await expect(page.getByRole("button", { name: "회의록 정리" })).toBeVisible();
      console.log("문서", await body.innerText());
      await layout(page, `문서-${size}-마침`);
      await page.getByRole("button", { name: "회의록 정리" }).click();
      await expect(body.getByText("정한 것")).toBeVisible();
      await layout(page, `문서-${size}-회의록`);
      console.log("회의록", await body.innerText());
      await page.getByRole("button", { name: "되돌리기" }).click();
      await expect(body.getByText("정한 것")).toHaveCount(0);
      await expect(body).toContainText("캠프");
    });

    test.skip(`한글 ${size}`, async ({ openAs }) => {
      const page = await openAs(TEACHER);
      await ready(page);
      await openBoard(page);
      await page.locator("#content").getByText("문서", { exact: true }).click();
      await page.getByRole("button", { name: "새 문서" }).click();
      await page.getByRole("menuitem", { name: "한글", exact: true }).click();
      await page.setViewportSize(viewport);
      const frame = page.locator("iframe[data-ready]");
      await expect(frame).toBeVisible({ timeout: 60_000 });
      const text = () => frame.evaluate((one) => one.contentWindow.altsisHwp.text());
      await layout(page, `한글-${size}-처음`);
      await page.getByRole("button", { name: "말로 쓰기" }).click();
      await expect.poll(text, { timeout: 90_000 }).toContain("캠프");
      await layout(page, `한글-${size}-듣는중`);
      await expect.poll(text, { timeout: 90_000 }).toContain("빌리기로");
      await page.getByRole("button", { name: "마침" }).click();
      await page.getByRole("button", { name: "회의록 정리" }).click();
      await expect.poll(text).toMatch(/^안건[\s\S]*받아쓴 글[\s\S]*캠프/);
      await layout(page, `한글-${size}-회의록`);
      console.log("한글", await text());
      await page.getByRole("button", { name: "되돌리기" }).click();
      await expect.poll(text).not.toContain("안건");
      expect(await text()).toContain("캠프");
    });

    test(`보드 채팅 ${size}`, async ({ openAs }) => {
      const page = await openAs(TEACHER);
      await ready(page);
      await openBoard(page);
      await expect(page).toHaveURL(/boards\/[^/?#]+/);
      const id = page.url().match(/[0-9a-f]{24}/)?.[0];
      const on = await page.context().request.put(`${API}/boards/${id}`, { data: { chatEnabled: true } });
      console.log("보드 채팅 켜기", on.status(), page.url());
      await page.reload();
      const tabs = page.getByRole("tab");
      await expect(tabs.first()).toBeVisible();
      console.log("탭", await tabs.allInnerTexts());
      await tabs.filter({ hasText: "채팅" }).first().click({ timeout: 10_000 });
      await expect(page.locator("#content").getByRole("button", { name: "말로 쓰기" })).toBeVisible();
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      await speak(page, page.locator("#content"), `보드채팅-${size}`);
    });

    test(`1:1 채팅 ${size}`, async ({ openAs }) => {
      const page = await openAs(TEACHER);
      await ready(page);
      await page.goto(HOME);
      const me = await (await page.context().request.get(`${API}/users/current`)).json();
      const sid = JSON.stringify(me).match(/"school":"([0-9a-f]{24})"/)?.[1];
      const found = await page.context().request.get(`${API}/chats/users`, { params: { q: "", direct: "true", sid } });
      const { users = [] } = await found.json();
      const other = users.find((one) => one.userId === OTHER_TEACHER.userId);
      console.log("상대", found.status(), users.length, !!other);
      await page.setViewportSize(viewport);
      await page.waitForTimeout(1500);
      await page.evaluate((directUser) => window.dispatchEvent(new CustomEvent("altsis:open-chat-panel", { detail: { directUser } })), { user: other.user || other._id, userId: other.userId, userName: other.userName });
      await expect(page.getByRole("button", { name: "말로 쓰기" })).toBeVisible();
      await speak(page, page.locator("body"), `1대1-${size}`);
    });

    test.skip(`Alter ${size}`, async ({ openAs }) => {
      const page = await openAs(TEACHER);
      await ready(page);
      await page.goto(HOME);
      await page.getByRole("button", { name: "Alter 열기" }).click();
      await expect(page.getByRole("button", { name: "말로 쓰기" })).toBeVisible();
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      await speak(page, page.locator("body"), `Alter-${size}`);
    });
  });
}
