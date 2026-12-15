import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { finalConsonant, particle, quoteWith } from "../particle.js";
import { clipWords } from "../text.js";

const alterRoot = join(process.cwd(), "src/alter");

const sourceFiles = (dir, found = []) => {
  for (const name of readdirSync(dir)) {
    if (name === "__tests__" || name === "eval") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, found);
    else if (name.endsWith(".js")) found.push(path);
  }
  return found;
};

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

describe("particles after values that change", () => {
  test("quoteWith quotes a title and picks its particle", () => {
    expect(quoteWith("광합성 단원 확인 퀴즈", "을/를")).toBe("「광합성 단원 확인 퀴즈」를");
    expect(quoteWith("2학년 과학", "을/를")).toBe("「2학년 과학」을");
    expect(quoteWith("학부모 상담", "은/는")).toBe("「학부모 상담」은");
  });

  // 2026-12-12 햇살중: 카드에 「광합성 단원 확인 퀴즈」을. 제목처럼 바뀌는 값 뒤에 조사를 손으로 적으면
  // 받침이 맞을 때만 맞는다. 값 뒤 조사는 quoteWith/particle로 고른다.
  test("no hand-written particle follows an interpolated value", () => {
    // 받침이 늘 같은 말(「선생님」·「값」) 뒤라 고정해도 되는 줄은 "조사 고정" 주석을 단다.
    const fixed = /\$\{[^`]*?\}」?(을|를|이|가|은|는|과|와|으로|로)(?![가-힣])/u;
    const offenders = sourceFiles(alterRoot).flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .map((line, index) => (fixed.test(line) && !line.includes("조사 고정") ? `${path.slice(alterRoot.length + 1)}:${index + 1}` : null))
        .filter(Boolean),
    );
    expect(offenders).toEqual([]);
  });

  // 2026-12-16 #1224: particle()는 조사만 돌려주는데 낱말 없이 써서 「리마인더를 으로 고쳤습니다」가 나갔다.
  // `${particle(` 바로 앞은 그 낱말(값·」·괄호)이어야 한다. 띄어쓰기나 글 머리 뒤면 낱말이 빠진 것이다.
  test("particle() always follows the word it attaches to", () => {
    const bare = /(^|[\s`(])\$\{particle\(/;
    const offenders = sourceFiles(alterRoot).flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .map((line, index) => (bare.test(line) ? `${path.slice(alterRoot.length + 1)}:${index + 1}` : null))
        .filter(Boolean),
    );
    expect(offenders).toEqual([]);
  });
});

describe("clipWords", () => {
  test("cuts at a word boundary and marks the cut", () => {
    expect(clipWords("식물 세포에서 광합성이 주로 일어나는 세포 소기관은 무엇인가요?", 24)).toBe("식물 세포에서 광합성이 주로 일어나는 세포…");
    expect(clipWords("짧은 질문", 24)).toBe("짧은 질문");
    expect(clipWords("가".repeat(30), 10)).toBe(`${"가".repeat(9)}…`);
  });
});
