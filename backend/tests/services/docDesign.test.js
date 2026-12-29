/**
 * 문서의 디자인 지키기: 모델은 번호와 글만 쓰고, 꾸밈은 원문에서 되쓴다.
 */
import { comesFromDesign, comesFromText, dress, readDesign, takeMarks, wantsPlain, withoutMarks } from "../../src/services/docDesign/index.js";
import { DESIGNED, HEADING, SCHEDULE, WRITTEN } from "../fixtures/designedDocument.js";

const design = readDesign(DESIGNED);
const wear = (written, from = design) => {
  const { content, marks } = takeMarks(written);
  return dress(from, content, marks);
};

test("모델이 볼 글에는 번호와 글만 있고 색과 태그가 없다", () => {
  expect(design.outline).toContain("[[1]]\n| 동아리 계획<br>별 보는 밤 |");
  expect(design.outline).toContain("[[3]]\n## 목표");
  expect(design.outline).toContain("| 차시 | 활동 |\n| --- | --- |\n| 1차시 | 별자리 익히기 |");
  expect(design.outline).not.toMatch(/#[0-9a-f]{6}|style=|<(?!br>)/);
  expect(design.outline.length).toBeLessThan(DESIGNED.length / 4);
});

test("받은 글을 그대로 돌려주면 원문과 글자까지 같다. 번호를 빠뜨려도 같다", () => {
  expect(wear(design.outline).content).toBe(DESIGNED);
  expect(dress(design, takeMarks(design.outline).content).content).toBe(DESIGNED);
});

test("새 내용으로 써도 상자·제목·표의 꾸밈이 그대로다", () => {
  const { content, dressed, plain } = wear(WRITTEN);
  expect([dressed, plain]).toEqual([8, 0]);
  expect(content).toContain('<h1 style="text-align: center"><span style="color: #ffffff">물길 따라 걷기</span></h1>');
  expect(content).toContain('<p style="text-align: right"><span style="color: #8a6d7f">환경부</span></p>');
  // 줄이 늘면 줄무늬를 이어 간다
  expect(content).toContain(SCHEDULE([["1차시", "하천 걷기"], ["2차시", "물 떠 보기"], ["3차시", "지도 그리기"], ["4차시", "발표하기"]]));
  // 같은 번호를 두 번 쓴 제목은 차례를 새로 매긴다
  [HEADING(1, "배울 것"), HEADING(2, "차례"), HEADING(3, "준비물")].forEach((line) => expect(content).toContain(line));
  expect(content).not.toMatch(/별자리|망원경|\[\[/);
});

test.each([
  ["번호와 글을 한 줄에", (text) => text.replace(/\]\]\n/g, "]] ")],
  ["괄호에 빗금을 붙여", (text) => text.replace(/\[\[(\d)\]\]/g, "\\[\\[$1\\]\\]")],
  ["본문 전체를 코드 칸에", (text) => `\`\`\`markdown\n${text}\n\`\`\``],
  ["표를 HTML로", (text) => text.replace(/\| 차시[\s\S]*발표하기 \|/, "<table><tr><th>차시</th><th>활동</th></tr><tr><td>1차시</td><td>하천 걷기</td></tr><tr><td>2차시</td><td>물 떠 보기</td></tr><tr><td>3차시</td><td>지도 그리기</td></tr><tr><td>4차시</td><td>발표하기</td></tr></table>")],
])("모델이 %s 적어도 같은 문서가 된다", (_how, change) => {
  expect(wear(change(WRITTEN)).content).toBe(wear(WRITTEN).content);
});

test("상자에 제목 한 줄만 쓰면 제목 자리에 들어간다", () => {
  const { content } = wear("[[1]]\n# 물길 따라 걷기");
  expect(content).toContain('<td style="background-color: #7a1f5c;"><h1 style="text-align: center"><span style="color: #ffffff">물길 따라 걷기</span></h1></td>');
});

test("번호 없이 쓴 글도 꼴이 맞는 자리의 꾸밈을 입는다", () => {
  const { content } = dress(design, takeMarks(WRITTEN).content);
  expect(content).toContain(HEADING(2, "차례"));
  expect(content).toContain('background-color: #7a1f5c; border: 1px solid #7a1f5c;');
});

test("표의 열이 늘어도 칸마다 꾸밈이 있다", () => {
  const { content } = wear("[[6]]\n| 차시 | 활동 | 준비 |\n| --- | --- | --- |\n| 1차시 | 걷기 | 장화 |");
  expect(content.match(/<th /g)).toHaveLength(3);
  expect(content.match(/<td style="background-color: #ffffff; border: 1px solid #d9b8cd;">/g)).toHaveLength(3);
  expect(content).toContain(">장화</td>");
});

test("글이 하나도 빠지지 않고, 표에 쓴 꺾쇠는 글자로 남는다", () => {
  const { content } = wear("[[6]]\n| 차시 | 활동 |\n| --- | --- |\n| 1차시 | <b>둘</b> & 셋 |\n\n없던 문단입니다.");
  expect(content).toContain("&lt;b&gt;둘&lt;/b&gt; &amp; 셋");
  expect(content).toContain("없던 문단입니다.");
});

test("가려서 보인 글은 그대로 돌아오면 원문으로 되살린다", () => {
  const masked = readDesign(DESIGNED, { mask: (text) => text.replace("과학부", "[가림]") });
  expect(masked.outline).not.toContain("과학부");
  expect(wear(masked.outline, masked).content).toBe(DESIGNED);
});

test("꾸밈이 없는 글과 지나치게 긴 글은 디자인으로 읽지 않는다", () => {
  expect(readDesign("# 회의록\n\n- 정한 것\n\n| 가 | 나 |\n| --- | --- |\n| 1 | 2 |")).toBeNull();
  expect(readDesign("")).toBeNull();
  expect(readDesign(`${DESIGNED}\n\n${"줄\n\n".repeat(2000)}`)).toBeNull();
});

test("닫히지 않은 태그가 겹겹이 있어도 멈추지 않는다", () => {
  const started = Date.now();
  const broken = readDesign(`<table><tr><td>${"<p>".repeat(50000)}글</td></tr></table>`);
  if (broken) wear(broken.outline, broken);
  expect(Date.now() - started).toBeLessThan(3000);
});

test("자료 칸에서 바뀐 줄바꿈을 되돌리고, 답의 번호를 뗀다", () => {
  expect(takeMarks("가‹br›나").content).toBe("가<br>나");
  expect(withoutMarks("앞 [[3]] 뒤")).toBe("앞 뒤");
});

test("고친 글인지와, 디자인 없이 쓰겠다는 번호를 읽는다", () => {
  expect(comesFromDesign(design, takeMarks(design.outline).content.replace("관찰을", "느낌을"))).toBe(true);
  expect(comesFromDesign(design, "# 상담 안내\n\n신청해 주세요.")).toBe(false);
  expect(comesFromText("", "# 상담 안내")).toBe(false);
  const plain = takeMarks("[[0]]\n\n# 상담 안내\n\n신청해 주세요.");
  expect(plain.content).toBe("# 상담 안내\n\n신청해 주세요.");
  expect([plain.marks, takeMarks(WRITTEN).marks, new Map()].map(wantsPlain)).toEqual([true, false, false]);
});
