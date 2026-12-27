/** 활동 응답의 제목과 검색용 글. 화면의 내 응답 찾기와 같은 규칙이다. */
import { matchesWords, queryWords, responseSearchText, responseTitle } from "../../src/services/responseDigest.js";

const fields = [
  { _id: "c", type: "content", label: "안내" },
  { _id: "t", type: "text", label: "제목" },
  { _id: "b", type: "richText", label: "기안문" },
  { _id: "a", type: "approval", label: "결재자" },
  { _id: "f", type: "file", label: "첨부 파일" },
  { _id: "o", type: "text", label: "담당자 메모", permission: "owner" },
];

test("the title is the 「제목」 field, else the first short answer, else empty", () => {
  expect(responseTitle({ t: "  겨울 캠프   지출 품의 " }, fields)).toBe("겨울 캠프 지출 품의");
  const noTitleField = [{ _id: "x", type: "textarea", label: "소감" }, { _id: "y", type: "text", label: "이름" }];
  expect(responseTitle({ x: "<p>재미있었다</p>", y: "하준" }, noTitleField)).toBe("재미있었다");
  expect(responseTitle({ t: "" }, [{ _id: "t", type: "text", label: "제목" }])).toBe("");
  expect(responseTitle(undefined, undefined)).toBe("");
});

test("the search text holds what the respondent wrote, without tags, picture data or others' fields", () => {
  const data = {
    c: "안내 글",
    t: "겨울 캠프",
    b: '<p>1. <strong>예산계획</strong></p><img src="data:image/png;base64,AAAA1234"/>',
    a: [{ userName: "결재하는 사람" }],
    f: [{ originalName: "영수증.pdf" }],
    o: "담당자만 쓰는 글",
  };
  const text = responseSearchText(data, fields, ["결재 양식"]);
  expect(text).toBe("결재 양식 겨울 캠프 1. 예산계획");
});

test("every word of the query must be there, in any order and case", () => {
  const text = responseSearchText({ t: "Winter 캠프 지출" }, fields);
  expect(matchesWords(text, queryWords("  지출  winter "))).toBe(true);
  expect(matchesWords(text, queryWords("지출 여름"))).toBe(false);
  expect(queryWords("   ")).toEqual([]);
  expect(queryWords(undefined)).toEqual([]);
});

test("짝이 없는 기호가 이어진 긴 글도 길이만큼만 걸린다", () => {
  const fields = [{ _id: "f1", type: "textarea", label: "내용" }];
  for (const piece of ["<", "data:"]) {
    const started = Date.now();
    responseSearchText({ f1: piece.repeat(1_000_000 / piece.length) }, fields);
    expect(Date.now() - started).toBeLessThan(3000);
  }
});
