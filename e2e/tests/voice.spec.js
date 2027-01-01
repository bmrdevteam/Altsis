/** 한 번 보는 시험: 가짜 마이크에 합성 음성을 넣어 네 곳에서 말로 써 본다. 합치지 않는다. */
import { expect, HOME, OTHER_TEACHER, TEACHER, test, unique } from "./screen.js";

const MINUTES = { agenda: ["겨울 캠프 일정"], decisions: ["버스는 두 대를 빌리기"], todos: [{ task: "안내문 보내기", who: "", due: "금요일" }] };
const shot = (page, name) => page.screenshot({ path: `test-results/shots/${name}.png` });
const ready = async (page) => {
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log("콘솔", m.text().slice(0, 300)));
  await page.route("**/api/ai/voice-minutes", async (route) => {
    console.log("보낸 글", JSON.stringify(route.request().postDataJSON()).slice(0, 400));
    await route.fulfill({ json: MINUTES, headers: { "access-control-allow-origin": "http://localhost:3030", "access-control-allow-credentials": "true" } });
  });
};
const WIDTHS = { pc: { width: 1280, height: 800 }, phone: { width: 390, height: 780 } };

for (const [size, viewport] of Object.entries(WIDTHS)) {
  test(`문서 ${size}`, async ({ openAs }) => {
    const page = await openAs(TEACHER);
    await ready(page);
    await page.goto(`${HOME}boards`);
    await page.getByRole("button", { name: /^교무보드/ }).click();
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
    await shot(page, `doc-${size}-1`);
    await expect(body).toContainText("회의", { timeout: 90_000 });
    console.log(size, "첫 글까지", Date.now() - from, "ms");
    await shot(page, `doc-${size}-2`);
    await expect(body).toContainText("빌리기로", { timeout: 60_000 });
    await page.getByRole("button", { name: "멈춤" }).click();
    await expect(page.getByRole("button", { name: "이어 말하기" })).toBeVisible();
    await shot(page, `doc-${size}-3`);
    await page.getByRole("button", { name: "마침" }).click();
    console.log("문서", await body.innerText());
    await shot(page, `doc-${size}-4`);
    await page.getByRole("button", { name: "회의록 정리" }).click();
    await expect(body.getByText("정한 것")).toBeVisible();
    await shot(page, `doc-${size}-5`);
    await page.getByRole("button", { name: "되돌리기" }).click();
    await expect(body.getByText("정한 것")).toHaveCount(0);
    await expect(body).toContainText("회의");
  });

  test(`한글 ${size}`, async ({ openAs }) => {
    const page = await openAs(TEACHER);
    await ready(page);
    await page.goto(`${HOME}boards`);
    await page.getByRole("button", { name: /^교무보드/ }).click();
    await page.locator("#content").getByText("문서", { exact: true }).click();
    await page.getByRole("button", { name: "새 문서" }).click();
    await page.getByRole("menuitem", { name: "한글", exact: true }).click();
    await page.setViewportSize(viewport);
    const frame = page.locator("iframe[data-ready]");
    await expect(frame).toBeVisible({ timeout: 60_000 });
    const text = () => frame.evaluate((one) => one.contentWindow.altsisHwp.text());
    await page.getByRole("button", { name: "말로 쓰기" }).click();
    await expect.poll(text, { timeout: 90_000 }).toContain("빌리기로");
    await shot(page, `hwp-${size}-1`);
    await page.getByRole("button", { name: "마침" }).click();
    await page.getByRole("button", { name: "회의록 정리" }).click();
    await expect.poll(text).toMatch(/^안건[\s\S]*받아쓴 글[\s\S]*회의/);
    await shot(page, `hwp-${size}-2`);
    console.log("한글", await text());
    await page.getByRole("button", { name: "되돌리기" }).click();
    await expect.poll(text).not.toContain("안건");
    expect(await text()).toContain("회의");
  });

  test(`채팅과 Alter ${size}`, async ({ openAs }) => {
    const page = await openAs(TEACHER);
    await ready(page);
    const speak = async (scope, name) => {
      await scope.getByRole("button", { name: "말로 쓰기" }).click();
      const field = scope.getByRole("textbox").last();
      await expect(field).toHaveValue(/회의/, { timeout: 90_000 });
      await shot(page, `${name}-${size}-1`);
      await scope.getByRole("button", { name: "마침" }).click();
      await expect(scope.getByRole("button", { name: "말로 쓰기" })).toBeVisible();
      console.log(name, await field.inputValue());
      await shot(page, `${name}-${size}-2`);
    };
    await page.goto(`${HOME}boards`);
    await page.getByRole("button", { name: /^교무보드/ }).click();
    await page.locator("#content").getByText("채팅", { exact: true }).click();
    await expect(page.locator("#content").getByRole("button", { name: "말로 쓰기" })).toBeVisible();
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500);
    await shot(page, `board-chat-${size}-0`);
    await speak(page.locator("#content"), "board-chat");
    await page.setViewportSize(WIDTHS.pc);
    await page.goto(HOME);
    await page.getByRole("button", { name: "Alter 열기" }).click();
    await expect(page.getByRole("button", { name: "말로 쓰기" })).toBeVisible();
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500);
    await shot(page, `alter-${size}-0`);
    await speak(page, "alter");
  });
}
