import { docFileNote } from "../turnNotes/local.js";

const prior = { title: "학부모 공개수업 안내", content: "학부모님께" };

describe("앞서 만든 문서를 파일로 받는 물음", () => {
  test("카드의 받기 메뉴를 알려 준다", () => {
    const note = docFileNote("이거 PDF로도 받을 수 있어?", prior);
    expect(note).toContain("PDF로 받기");
    expect(note).toContain("학부모 공개수업 안내");
  });
  test("앞 문서가 없거나, 파일 말이 없거나, 고쳐 달라는 말이면 붙지 않는다", () => {
    expect(docFileNote("이거 PDF로도 받을 수 있어?", null)).toBe("");
    expect(docFileNote("이거 언제까지 내야 해?", prior)).toBe("");
    expect(docFileNote("장소를 강당으로 고쳐서 PDF로 줘", prior)).toBe("");
  });
});
