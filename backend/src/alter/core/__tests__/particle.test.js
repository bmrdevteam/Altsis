import { finalConsonant, particle } from "../particle.js";

describe("korean particles", () => {
  test("hangul endings pick the matching particle", () => {
    expect(particle("「학부모 상담」", "을/를")).toBe("을");
    expect(particle("「앞으로 짧게 답해 주세요.」", "을/를")).toBe("를");
    expect(particle("국어 수업 계획", "과/와")).toBe("과");
    expect(particle("김교사", "과/와")).toBe("와");
    expect(particle("양식", "은/는")).toBe("은");
    expect(particle("평가", "이/가")).toBe("가");
  });

  test("ro keeps 로 after no final consonant or ㄹ", () => {
    expect(particle("「주간 회의」", "으로/로")).toBe("로");
    expect(particle("「교무회의 일정」", "으로/로")).toBe("으로");
    expect(particle("「학생 상담 2교시 연기」", "으로/로")).toBe("로");
    expect(particle("「교실」", "으로/로")).toBe("로");
  });

  test("numbers and latin letters are read aloud", () => {
    expect(particle("2026년 12월 15일 (화) 10:00", "으로/로")).toBe("으로");
    expect(particle("12월 16일 (수)", "으로/로")).toBe("로");
    expect(particle("3", "을/를")).toBe("을");
    expect(particle("PDF", "을/를")).toBe("를");
    expect(particle("HTML", "을/를")).toBe("을");
    expect(finalConsonant("")).toBe(0);
  });
});
