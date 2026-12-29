import { listReferent, listReferentNote, numberedItems } from "../listReferent.js";

const history = [
  { role: "user", content: "내 수업 목록 보여 줘" },
  {
    role: "assistant",
    content: "이번 학기 담당 수업은 3개입니다.\n1. 국어 탐구 (월 1·2교시, 수강 12명)\n2. 글쓰기 공방 (수 3교시, 수강 8명)\n3. 독서 토론 (금 5교시, 수강 15명)",
  },
];

describe("앞 답 번호 목록을 차례로 가리킴(기준선 context-referent)", () => {
  test("「두 번째 수업」은 앞 답 2번 줄", () => {
    expect(listReferent("두 번째 수업은 수강생이 몇 명이야?", history)).toEqual({ n: 2, text: "글쓰기 공방 (수 3교시, 수강 8명)", count: 3 });
    expect(listReferentNote("두번째 거 언제야?", history)).toContain("「글쓰기 공방 (수 3교시, 수강 8명)」");
    expect(listReferent("What about the third one?", history)?.n).toBe(3);
  });

  test("목록이 없거나 차례가 목록 밖이거나 서수가 둘이면 붙이지 않는다", () => {
    expect(listReferentNote("두 번째 수업은?", [])).toBe("");
    expect(listReferentNote("다섯 번째 수업은?", history)).toBe("");
    expect(listReferentNote("첫 번째랑 두 번째 비교해 줘", history)).toBe("");
    expect(listReferentNote("둘째 주 일정 알려 줘", history)).toBe("");
    expect(listReferentNote("두 번째 수업은?", [{ role: "assistant", content: "수업이 없습니다." }])).toBe("");
  });

  test("번호가 1부터 이어지지 않으면 목록으로 보지 않는다", () => {
    expect(numberedItems("2026. 12월\n1. 가\n3. 나")).toEqual([]);
  });
});
