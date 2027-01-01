import { headTagNote } from "../headTag.js";

test("맨 앞과 맨 뒤의 말머리만 알린다", () => {
  expect(headTagNote("[공지] 미제출 학생을 찾아 줘.")).toContain("「[공지]」");
  expect(headTagNote("미제출 학생을 찾아 줘. [긴급]")).toContain("「[긴급]」");
  for (const none of ["미제출 학생을 찾아 줘.", "「[공지] 소풍」 글 보여 줘", "[공지]", ""]) expect(headTagNote(none)).toBe("");
});
