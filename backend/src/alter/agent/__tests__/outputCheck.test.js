import { plainWords, polishAnswer, polishDraft, toolLabelMap } from "../outputCheck.js";

const NOW = new Date("2026-12-10T23:30:00Z");
const labels = toolLabelMap([
  { name: "get_my_courses", label: "내 수업" },
  { name: "write_document", label: "문서 작성" },
  { name: "remember" },
]);

describe("사용자에게 나가는 글 손질", () => {
  test("도구 이름은 라벨로, 내부 말은 사용자 말로 바꾼다(2026-12-11 실측: 표 칸에 '도구 결과에 강의실 정보가 없습니다')", () => {
    expect(plainWords("`get_my_courses`로 보니 도구 결과에 강의실 정보가 없습니다.", labels)).toBe(
      "내 수업으로 보니 조회 결과에 강의실 정보가 없습니다."
    );
    expect(plainWords("remember 해 둘게요", labels)).toBe("remember 해 둘게요");
  });

  test("답은 틀린 요일만 고치고, 초안은 빠진 요일까지 붙인다", () => {
    expect(polishAnswer("내일은 12/12(금)입니다. 12월 15일 회의", { now: NOW, labels })).toBe(
      "내일은 12/12(토)입니다. 12월 15일 회의"
    );
    const draft = { kind: "document", title: "안내", content: "12월 15일 회의" };
    expect(polishDraft(draft, { now: NOW, labels }).content).toBe("12월 15일(화) 회의");
    const same = { kind: "document", title: "안내", content: "날짜 없음" };
    expect(polishDraft(same, { now: NOW, labels })).toBe(same);
    expect(polishDraft({ kind: "form", content: "12월 15일" }, { now: NOW })).toEqual({ kind: "form", content: "12월 15일" });
  });
});
