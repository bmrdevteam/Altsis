import { particle, withParticle } from "./koParticle";

describe("koParticle", () => {
  test("으로/로는 받침 없음과 ㄹ 받침에 로를 붙인다", () => {
    expect(withParticle("새 글", "으로/로")).toBe("새 글로");
    expect(withParticle("새 활동", "으로/로")).toBe("새 활동으로");
    expect(withParticle("보드", "으로/로")).toBe("보드로");
  });

  test("끝 기호를 건너뛰고 받침을 본다", () => {
    expect(particle("「회의록」", "을/를")).toBe("을");
    expect(particle("「가정통신문」", "을/를")).toBe("을");
    expect(particle("「공지 메모」", "을/를")).toBe("를");
  });

  test("숫자와 영문은 읽는 소리로 판단한다", () => {
    expect(particle("2026", "을/를")).toBe("을");
    expect(particle("report.pdf", "을/를")).toBe("를");
    expect(particle("gpt-4o-mini", "으로/로")).toBe("로");
    expect(particle("plan.xlsx", "이/가")).toBe("가");
    expect(particle("file.html", "을/를")).toBe("을");
  });
});
