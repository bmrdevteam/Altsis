import { yearShiftNote } from "../yearShift.js";

test("작년 문서를 올해 것으로 고칠 때 제목의 해는 한 해만 올린다(tc-doc-update-old)", () => {
  expect(yearShiftNote("작년 계획서야. 올해 것으로 고쳐 줘.\n# 2025 겨울 방학 도서관 운영 계획")).toContain("한 해만");
  expect(yearShiftNote("올해 행사 알려 줘")).toBe("");
});
