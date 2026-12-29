import { composeChanged, composeIsEmpty, contentForInstruction, contentForLearning, plainText } from "./composeGuard";

test("편집기 HTML을 지침으로 바꾸면 태그 없이 글만 남긴다(#2570)", () => {
  expect(plainText('<p style="text-align: center">가운데 글</p><p>둘째</p>')).toBe("가운데 글\n둘째");
  expect(plainText("태그 없는 글")).toBe("태그 없는 글");
});

test("빈 항목과 고친 것을 가린다", () => {
  expect(composeIsEmpty(" ", "<p></p>")).toBe(true);
  expect(composeIsEmpty("제목", "")).toBe(false);
  const a = { kind: "learning", visibility: "school", title: "", content: "", skillTags: [] };
  expect(composeChanged(a, { ...a, title: "새 글" })).toBe(true);
  expect(composeChanged(a, a)).toBe(false);
  expect(composeChanged(null, a)).toBe(false);
});

describe("유형 바꾸기 (#2607)", () => {
  const rich = "<table><tr><td>A</td><td>90점</td></tr></table><p style=\"text-align:center\">가운데</p>";
  test("지침에서 고치지 않고 돌아오면 원래 글", () => {
    const { content, memo } = contentForInstruction(rich);
    expect(content).not.toContain("<");
    expect(contentForLearning(content, memo)).toBe(rich);
  });
  test("지침에서 고쳤으면 고친 글", () => {
    const { content, memo } = contentForInstruction(rich);
    expect(contentForLearning(content + " 더", memo)).toBe(content + " 더");
  });
});
