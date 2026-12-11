import { contractFor, missingParts } from "../docContracts.js";

describe("문서 종류별 계약", () => {
  test("제목을 먼저, 없으면 요청으로 종류를 고른다", () => {
    expect(contractFor({ title: "교과협의회 회의록" }).id).toBe("minutes");
    expect(contractFor({ title: "상담 주간", request: "학부모 상담 가정통신문 써 줘" }).id).toBe("parent-letter");
    expect(contractFor({ title: "Winter Concert Notice" }).id).toBe("notice");
    expect(contractFor({ title: "봄 시", request: "봄에 관한 짧은 글" })).toBeNull();
  });

  test("빠진 항목을 찾고, 학교 이름이 있으면 발신도 본다(2026-12-11 실측: 회의록 180자, 할 일 표 없음)", () => {
    const minutes = contractFor({ title: "회의록" });
    expect(missingParts(minutes, "일시: 12월 15일\n장소: 3층 회의실\n참석: 5명\n결정: 수행평가 40%")).toEqual([
      "할 일 표(할 일 | 담당 | 기한)",
      "다음 회의",
    ]);
    const table = "| 할 일 | 담당 | 기한 |\n|---|---|---|\n| 계획 제출 | 김교사 | 12/18 |";
    expect(missingParts(minutes, `일시 장소 참석 결정 다음 회의\n${table}`)).toEqual([]);
    const letter = contractFor({ title: "가정통신문" });
    expect(missingParts(letter, "2026년 12월 11일\n신청 방법\n문의: 교무실\n학교장", { schoolName: "별빛학교" })).toEqual([
      "발신 학교 이름(별빛학교)",
    ]);
    expect(missingParts(null, "무엇이든")).toEqual([]);
  });
});
