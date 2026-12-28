import { lessonsIn, missingLessons } from "../../core/lessonSpan.js";
import { asksDayAdvice } from "../../routing/rules/dayAsk.js";
import { lessonBundleNote, lessonsAsked } from "../../routing/rules/lessonSpan.js";
import tool from "../defs/writeDocument.tool.js";

const ASK = "중1 미술 '기하학 패턴 에코백 디자인' 2차시 프로젝트 수업안 짜줘. 1차시는 아이디어 스케치, 2차시는 채색·발표야.";
const ONE = "# 수업안\n| 차시 | 2차시 프로젝트 중 2차시 (1차시: 아이디어 스케치) |\n|---|---|\n| 도입 | 5분 |";
const FLOW = "| 도입 | 5분 |\n| 전개 | 30분 |\n| 정리 | 10분 |";
const BOTH = `# 수업안\n## 1차시: 아이디어 스케치 (45분)\n${FLOW}\n## 2차시: 채색과 발표 (45분)\n### 흐름\n${FLOW}`;

describe("여러 차시 묶음의 수업안(#2895)", () => {
  it("묶음의 차시 수를 읽고, 그 번째 차시 하나를 뜻할 수 있는 말은 세지 않는다", () => {
    expect(lessonsAsked(ASK)).toBe(2);
    expect(lessonsAsked("프로젝트 수업 6차시로 짜 줘")).toBe(6);
    expect(lessonsAsked("이차함수의 활용 2차시 수업안 써 줘. 차시마다 도입 5분, 전개 30분, 정리 15분이야.")).toBe(2);
    for (const one of ["과학 8차시 수업안 써 줘", "3차시를 하루에 못 나가서 4차시까지 두 시간을 붙여 줘", "다음 차시 수업안"]) expect(lessonsAsked(one)).toBe(0);
  });
  it("제목이나 표 줄로 있는 차시만 센다", () => {
    expect(missingLessons(ONE, 2)).toEqual([1, 2]);
    expect(missingLessons(BOTH, 2)).toEqual([]);
    expect([...lessonsIn("| 1차시 | 가 |\n| **2차시** | 나 |\n| 3~4차시 (연속) | 다 |\n### 제5차시")]).toEqual([1, 2, 3, 4, 5]);
  });
  it("짧은 묶음에서 개요 표의 한 줄은 계획이 아니다. 긴 묶음은 표의 줄로도 센다", () => {
    const overview = "# 에코백 (2차시 수업안)\n## 0. 프로젝트 개요 (1차시와 2차시)\n| 1차시 | 스케치 |\n| **2차시 (이 수업안)** | 채색 |\n## 4. 수업 흐름 (45분)";
    expect(missingLessons(overview, 2)).toEqual([1, 2]);
    expect(missingLessons(`## 4-1. 1차시 수업 흐름\n${FLOW}\n## 2차시: 채색\n${FLOW}`, 2)).toEqual([]);
    // 두 줄 요약은 계획이 아니다
    expect(missingLessons(`## 1차시 요약 (스케치, 참고)\n스케치 2안을 그린다.\n## 2차시 수업안 (45분)\n### 도입\n${FLOW}`, 2)).toEqual([1]);
    expect(missingLessons("| 1차시 | 가 |\n| 2차시 | 나 |\n| 3~4차시 | 다 |", 4)).toEqual([]);
    expect(lessonBundleNote(ASK)).toContain("수업 2개");
    expect(lessonBundleNote("과학 8차시 수업안 써 줘")).toBe("");
  });
  it("빠진 차시가 있으면 두 번까지 돌려보낸다", async () => {
    const ctx = { userMessage: ASK, turnFacts: {} };
    for (let i = 0; i < 2; i += 1) expect(await tool.handler(ctx, { title: "수업안", content: ONE })).toMatchObject({ redo: true });
    expect((await tool.handler(ctx, { title: "수업안", content: ONE })).draft).toBeTruthy();
    expect((await tool.handler({ userMessage: ASK, turnFacts: {} }, { title: "수업안", content: BOTH })).draft).toBeTruthy();
  });
});

describe("준 자료의 우선순위는 하루 할 일이 아니다(#2893)", () => {
  const ask = "예산 한도가 250,000원이야. 우선순위 '상'부터 고르고, 예산 안으로 확정 목록을 짜 줘.";
  it("자료로 일하는 대화에서만, 내 하루를 말하지 않을 때만 뺀다", () => {
    expect(asksDayAdvice(ask, { given: true })).toBe(false);
    expect(asksDayAdvice("오늘 할 일 우선순위 정해 줘", { given: true })).toBe(true);
    expect(asksDayAdvice("우선순위 좀 정해 줘")).toBe(true);
  });
});
