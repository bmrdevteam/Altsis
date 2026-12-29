import { readerNoteOf } from "../docSkeletons.js";
import { scoreBandsNote } from "../gradeFacts.js";

describe("등급 기준을 구간으로 푼다", () => {
  test("줄어드는 기준 셋 이상", () => {
    const note = scoreBandsNote("A 90 이상, B 80 이상, C 70 이상, D 60 이상, 나머지 E야.");
    expect(note).toContain("D 60 이상 70 미만");
    expect(note).toContain("A 90 이상,");
  });
  test("등급 기준이 아니면 없다", () => {
    expect(scoreBandsNote("10명 이상이면 할인, 3일 이상 걸려")).toBe("");
    expect(scoreBandsNote("장려 3회 이상, 우수 5회 이상, 최우수 10회 이상")).toBe("");
    expect(scoreBandsNote("")).toBe("");
  });
});

test("부모께 보내는 글 안내는 한 번만 붙는다", () => {
  expect(readerNoteOf("가온이 어머니께 보낼 글로 써 줘")).toContain("먼저 있었던 일부터");
  const both = readerNoteOf("보호자께, 어머니께 보낼 글");
  expect(both.split("먼저 있었던 일부터").length).toBe(2);
  expect(readerNoteOf("교감 선생님께 보낼 글")).toBe("");
  // 메모 속 사실의 「어머니께 전화」는 받는 이가 아니다(tw-accident)
  expect(readerNoteOf("경위서로 정리해 줘. 14:20 어머니께 전화. 앞으로 어떻게 할지도 적어 줘.")).toBe("");
  expect(readerNoteOf("보호자께 문자 보냄. 이 메모로 표 만들어 줘")).toBe("");
});
