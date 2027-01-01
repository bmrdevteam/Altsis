/** 임시 시험: 옆으로 민 표의 남는 칸을 진짜 크롬에서 잰다. 합치지 않는다. */
import { expect, HOME, TEACHER, test } from "./screen.js";

const SIZES = [
  ["휴대폰", 412, 915],
  ["좁은 PC", 800, 900],
  ["PC", 1280, 900],
];

/** 옆으로 민 뒤, 칸마다 상자에서의 자리와 붙는 방식 */
const measure = (table, scroll) =>
  table.evaluate(async (node, to) => {
    const box = node.parentElement;
    box.scrollLeft = to === "끝" ? box.scrollWidth : to;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const left = box.getBoundingClientRect().left;
    const row = (tr) =>
      Array.from(tr.cells).map((cell) => {
        const rect = cell.getBoundingClientRect();
        const line = getComputedStyle(cell, "::before");
        return {
          text: cell.textContent.trim().slice(0, 8),
          x: Math.round(rect.left - left),
          right: Math.round(rect.right - left),
          position: getComputedStyle(cell).position,
          line: line.content === "none" ? "" : `${line.borderLeftWidth} @${line.left}/${line.right}`,
        };
      });
    return {
      scrollLeft: Math.round(box.scrollLeft),
      box: box.clientWidth,
      table: node.offsetWidth,
      attrs: node.getAttributeNames().filter((name) => name.startsWith("data-")).map((name) => `${name}=${node.getAttribute(name)}`),
      head: row(node.tHead.rows[node.tHead.rows.length - 1]),
      body: row(node.tBodies[0].rows[1] ?? node.tBodies[0].rows[0]),
    };
  }, scroll);

/** 화면 사진에서 표의 세로줄 x가 머리 줄과 본문 줄에서 선의 색인지(칸 높이의 1/6 자리) */
const lineAt = async (page, table, index, side) => {
  const spots = await table.evaluate(
    (node, [column, edge]) => {
      const rows = [node.tHead.rows[node.tHead.rows.length - 1], ...Array.from(node.tBodies[0].rows).slice(0, 3)];
      return rows.map((tr) => {
        const cell = tr.cells[column < 0 ? tr.cells.length + column : column];
        const rect = cell.getBoundingClientRect();
        return { x: edge === "right" ? rect.right - 0.5 : rect.left + 0.5, y: rect.top + rect.height / 6 };
      });
    },
    [index, side],
  );
  const shot = (await page.screenshot()).toString("base64");
  const blank = await page.context().newPage();
  const colors = await blank.evaluate(
    async ([data, points]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext("2d");
      pen.drawImage(image, 0, 0);
      return points.map(({ x, y }) =>
        y < image.height ? Array.from(pen.getImageData(Math.floor(x), Math.floor(y), 1, 1).data).slice(0, 3).join(",") : "화면 밖",
      );
    },
    [shot, spots],
  );
  await blank.close();
  return colors;
};

/** 이름 칸과 그 옆 칸에서, 줄 사이 가로선의 어두운 점 수(같아야 선이 끊기거나 가늘어지지 않는다) */
const rules = async (page, table, index) => {
  const spots = await table.evaluate((node, column) => {
    const rows = [node.tHead.rows[node.tHead.rows.length - 1], ...Array.from(node.tBodies[0].rows).slice(0, 3)];
    const box = node.parentElement.getBoundingClientRect();
    return rows.map((tr) => {
      const rect = tr.cells[column].getBoundingClientRect();
      return { y: rect.bottom, xs: [rect.left + 10, Math.min(rect.right + 30, box.right - 90)] };
    });
  }, index);
  const shot = (await page.screenshot()).toString("base64");
  const blank = await page.context().newPage();
  const counts = await blank.evaluate(
    async ([data, points]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext("2d");
      pen.drawImage(image, 0, 0);
      return points.map(({ y, xs }) => xs.map((x) => Array.from({ length: 8 }, (_, i) => pen.getImageData(Math.floor(x), Math.round(y) - 4 + i, 1, 1).data[0]).join("-")));
    },
    [shot, spots],
  );
  await blank.close();
  return counts;
};

const say = (name, value) => console.log(`[잼] ${name} ${JSON.stringify(value)}`);

for (const [name, width, height] of SIZES) {
  test(`상태 칸 ${name}`, async ({ openAs }) => {
    const page = await openAs(TEACHER);
    await page.setViewportSize({ width, height });
    for (const tab of ["mentoring", "created"]) {
      await page.goto(`${HOME}courses#${tab}`);
      const table = page.locator("#content table").filter({ hasText: "상태" }).first();
      await expect(table.getByText("1학기 문학")).toBeVisible();
      for (const scroll of [0, 120, "끝"]) say(`${name} ${tab} ${scroll}`, await measure(table, scroll));
      const end = await measure(table, "끝");
      const middle = await measure(table, 60);
      const status = end.head.length - 1;
      expect(end.head[status].text).toBe("상태");
      // 민 만큼 함께 움직인다
      expect(Math.abs(middle.body[status].x - end.body[status].x - (end.scrollLeft - middle.scrollLeft))).toBeLessThanOrEqual(1);
      expect(middle.head[status].position).not.toBe("sticky");
    }
  });

  test(`평가 표 ${name}`, async ({ openAs }) => {
    const page = await openAs(TEACHER);
    page.on("dialog", (dialog) => say("알림 창", dialog.message()));
    await page.setViewportSize({ width, height });
    await page.goto(`${HOME}courses#mentoring`);
    await page.locator("#content table").getByText("1학기 문학").click();
    await expect(page).toHaveURL(/courses\/mentoring\/\w+/);
    await page.goto(`${page.url().split("#")[0]}#evaluation`);
    await page.reload();
    const table = page.locator("#content table").filter({ hasText: "수행평가" }).first();
    await table.getByText("홍길동").first().waitFor({ timeout: 8000 }).catch(async () => say("화면 글", [page.url(), await page.locator("#content").innerText()]));
    await expect(table.getByText("홍길동")).toBeVisible();
    await table.evaluate((node) => node.scrollIntoView({ block: "center" }));
    for (const scroll of [0, 120, "끝"]) {
      const now = await measure(table, scroll);
      const brief = (cells) => cells.map((cell) => `${cell.text || "·"}:${cell.x}~${cell.right}${cell.position === "sticky" ? " 붙음" : ""}${cell.line && ` 선 ${cell.line}`}`).join(" | ");
      say(`${name} 평가 ${scroll}`, { ...now, head: brief(now.head), body: brief(now.body) });
      const sticky = now.head.findIndex((cell) => cell.text === "이름");
      for (const index of now.head.keys()) expect.soft(Math.abs(now.head[index].x - now.body[index].x)).toBeLessThanOrEqual(1);
      say(`${name} 평가 ${scroll} 이름 선`, await lineAt(page, table, sticky, "right"));
      say(`${name} 평가 ${scroll} 가로선 두께`, await rules(page, table, sticky));
      say(`${name} 평가 ${scroll} 저장 선`, await lineAt(page, table, -1, "left"));
    }
  });
}
