import { outlineOf } from "./outline";

test("첫 큰 제목은 표지가 되고, 제목마다 새 슬라이드를 연다", () => {
  const md = "# 우리 **학교**\n2026학년도\n\n## 하는 일\n- 수업\n  - [프로젝트](https://a.b)\n### 여행\n1. 봄";
  expect(outlineOf(md)).toEqual([
    { cover: true, title: "우리 학교", lines: [{ text: "2026학년도" }] },
    { title: "하는 일", lines: [{ text: "수업" }, { text: "프로젝트", level: 1 }, { text: "여행", bold: true }, { text: "봄" }] },
  ]);
});

test("표는 제 슬라이드에 놓고, 넘치면 머리 줄과 함께 이어진다", () => {
  const rows = Array.from({ length: 12 }, (_, i) => `| ${i + 1} | 가 |`);
  const pages = outlineOf(["## 명단", "안내", "", "| 번호 | 이름 |", "|---|---|", ...rows].join("\n"));
  expect(pages.map(({ title, table }) => [title, table?.length])).toEqual([
    ["명단", undefined],
    ["명단", 10],
    ["명단", 4],
  ]);
  expect(pages[2].table?.[0]).toEqual(["번호", "이름"]);
  expect(outlineOf("<table><tr><td>가</td><td>나</td></tr><tr><td>다</td></tr></table>")[0].table).toEqual([
    ["가", "나"],
    ["다", ""],
  ]);
});

test("긴 글은 같은 제목으로 나눠 담는다", () => {
  const pages = outlineOf(`## 글\n${Array.from({ length: 20 }, (_, i) => `- ${i}`).join("\n")}`);
  expect(pages.map(({ title, lines }) => [title, lines.length])).toEqual([
    ["글", 9],
    ["글", 9],
    ["글", 2],
  ]);
  expect(outlineOf("  ")).toEqual([]);
});

test("그림은 글이 적은 쪽이면 그 옆에, 아니면 다음 쪽에 하나씩 놓는다", () => {
  const long = Array.from({ length: 9 }, (_, i) => `- 아주 긴 줄이라 반쪽 칸에는 두 줄로 놓이는 글 ${i}`).join("\n");
  const md = `# 여행\n![](a.png)\n\n## 봄\n- 꽃\n\n![꽃밭](b.png) <img src="c.png?x=1&amp;y=2" width="200" />\n\n## 글\n${long}\n\n<figure><img src="d.png"><figcaption>바다</figcaption></figure>`;
  expect(outlineOf(md).map(({ title, lines, picture }) => [title, lines.length, picture])).toEqual([
    ["여행", 0, undefined],
    ["", 0, "a.png"],
    ["봄", 1, "b.png"],
    ["봄", 0, "c.png?x=1&y=2"],
    ["글", 9, undefined],
    ["글", 1, "d.png"],
  ]);
});
