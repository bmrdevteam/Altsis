import { reviewedText } from "../reviewEdits.js";

const body = [
  "- 일시는 2027년 1월 5일 화요일 오후입니다",
  "- 장소는 교무실이고 네 명이 모였습니다",
  "- 졸업식은 2월 10일 오전 10시로 정했습니다",
  "- 축하 공연은 동아리 두 팀을 섭외합니다",
];
const doc = ["졸업식 준비 회의록 (2026. 1. 5.)", ...body].join("\n");

describe("검토가 바꿀 곳", () => {
  test("한 줄을 찾아 놓고 문서 전체를 다시 적었으면 두 판을 잇지 않고 새 판만 쓴다(teacher 8차 tc-doc-minutes)", () => {
    const next = ["졸업식 준비 회의록 (2027. 1. 5.)", ...body].join("\n");
    expect(reviewedText({ edits: [{ find: "졸업식 준비 회의록 (2026. 1. 5.)", replace: next }] }, doc)).toBe(next);
  });

  test("문서의 일부만 되풀이한 바꿀 곳은 건너뛰고 나머지는 적용한다", () => {
    const long = [doc, ...Array.from({ length: 10 }, (_, i) => `- ${i + 1}번째로 더 정한 일을 적은 줄입니다`)].join("\n");
    const out = reviewedText({ edits: [{ find: "졸업식 준비 회의록 (2026. 1. 5.)", replace: ["회의록", ...body].join("\n") }, { find: "네 명", replace: "다섯 명" }] }, long);
    expect(out).toBe(long.replace("네 명", "다섯 명"));
  });

  test("앞줄을 잡아 새 줄을 더하는 것은 그대로 적용한다", () => {
    const out = reviewedText({ edits: [{ find: body[1], replace: `${body[1]}\n- 마루는 출장으로 오지 못했습니다` }] }, doc);
    expect(out).toContain("- 마루는 출장으로 오지 못했습니다\n- 졸업식은");
  });
});
