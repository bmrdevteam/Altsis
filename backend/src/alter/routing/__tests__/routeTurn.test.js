import { usesSavedTemplate } from "../rules/templateAsk.js";
import { routeTurn, workDepsOf } from "../routeTurn.js";
import { asksOnly, boardWorkDeps, boardWorkFamilies, dispatchSkillForMessage, matchDispatchIntent } from "../rules/intent.js";
import { taskRequest } from "../rules/taskRequest.js";
import { loadSplit } from "../../eval/routing/load.js";

const ASKED = { role: "assistant", content: "어느 보드에 올릴까요?\n[보인 보기] 1학년 게시판 / 2학년 게시판" };

describe("routeTurn", () => {
  test("gives the same skill and families as the rules it gathers, for every dev golden case", () => {
    for (const one of loadSplit("dev")) {
      const pageContext = one.pageType ? { pageType: one.pageType } : null;
      const route = routeTurn({ message: one.message, history: one.history, pageContext });
      expect({ id: one.id, skill: route.skill, intent: route.intent, families: route.families }).toEqual({
        id: one.id,
        // 저장된 템플릿으로 쓰자는 말은 초안 스킬로 넘기지 않는다(#2778)
        skill: usesSavedTemplate(one.message) ? null : dispatchSkillForMessage(one.message, null),
        intent: usesSavedTemplate(one.message) ? null : matchDispatchIntent(one.message),
        families: boardWorkFamilies({ message: one.message, history: one.history, pageContext }),
      });
    }
  });

  test("a chip locked to another skill keeps the intent but does not switch", () => {
    const message = "문서 초안 만들어줘";
    const open = routeTurn({ message });
    expect(open.skill).toBeTruthy();
    const locked = routeTurn({ message, chip: { id: "some-other-skill" } });
    expect(locked.skill).toBeNull();
    expect(locked.intent).toBe(open.intent);
    expect(routeTurn({ message, chip: { id: "agent" } }).skill).toBe(open.skill);
  });

  test("alsoSays opens families without changing the skill or the request", () => {
    const message = "이거 넣어 줘";
    const plain = routeTurn({ message });
    const withHeader = routeTurn({ message, alsoSays: "이름 성취도 세부능력 특기사항" });
    expect(withHeader.request).toBe(plain.request);
    expect(withHeader.skill).toBe(plain.skill);
    expect(withHeader.families).toEqual(boardWorkFamilies({ message: `${message}\n이름 성취도 세부능력 특기사항` }));
  });

  test("request walks back through ask-back answers and flags showing what was saved", () => {
    const history = [{ role: "user", content: "공지 글을 만들고 만든 글을 다시 찾아 보여줘" }, ASKED];
    const route = routeTurn({ message: "1학년 게시판", history });
    expect(route.request).toBe(taskRequest("1학년 게시판", history));
    expect(route.flags.showSaved).toBe(true);
    expect(route.matchedRules).toContain("flag:showSaved");
    expect(routeTurn({ message: "1학년 게시판" }).flags.showSaved).toBe(false);
  });

  test("workDepsOf matches the old boardWorkDeps shape", () => {
    for (const message of ["다음 주 월요일 회의 일정 잡아 줘", "내 할 일 알려줘", "활동 문항 고쳐 줘"]) {
      expect(workDepsOf(routeTurn({ message }))).toEqual(boardWorkDeps({ message }));
    }
  });
  test("a question on a board page does not carry the page's write families", () => {
    const pageContext = { pageType: "board", boardId: "b1" };
    for (const message of ["이 표에서 점수가 가장 높은 학생과 그 점수는?", "지금 몇 명이 냈어?", "제출 목록 보여 줘"]) {
      expect(asksOnly(message)).toBe(true);
      expect(boardWorkFamilies({ message, pageContext })).toEqual([]);
    }
    // 일을 시키면 화면의 갈래를 그대로 싣는다.
    for (const message of ["마감 바꿔 줘", "이 활동 문항 하나 더 넣어 줘", "정리해 줘", "학생들에게 다시 알려 줘"]) {
      expect(asksOnly(message)).toBe(false);
      expect(boardWorkFamilies({ message, pageContext })).toEqual(expect.arrayContaining(["form", "board", "approval"]));
    }
    // 묻는 말이어도 저장·바꾸기를 시키면 묻기만이 아니다.
    expect(asksOnly("마감 연장해 줄 수 있어?")).toBe(false);
    expect(asksOnly("이 글 지워 줄래?")).toBe(false);
  });

  test("「기록 양식」은 학생 기록 갈래이고 활동 갈래(양식)를 열지 않는다(admin-tools r7)", () => {
    for (const message of ["우리 학교 기록 양식에 어떤 항목이 있는지 보여 줘", "기록양식에서 '독서' 항목 지워 줘"]) {
      expect(routeTurn({ message }).families).toEqual(["record"]);
    }
    expect(routeTurn({ message: "보드에 상담 신청 양식 만들어 줘" }).families).toContain("form");
  });
});

describe("따옴표 안 문장은 갈래 낱말로 읽지 않는다(2026-12-17 regress r6)", () => {
  test("저장할 맥락 문장의 「채점」은 활동·평가 갈래를 열지 않고, 따옴표 이름은 그대로 읽는다", () => {
    expect(routeTurn({ message: "학교 맥락에 추가해 줘: '이 학교 채점은 절대평가로 한다.'" }).families).toEqual([]);
    expect(routeTurn({ message: "'봄 소풍 신청서' 만들어 줘" }).families).toContain("form");
  });
});

describe("묻기만 하는 일정 말은 일정 쓰기 도구를 싣지 않는다(2026-12-18 비용)", () => {
  test("일정을 묻기만 하면 일정 갈래를 읽기로 싣는다", () => {
    const route = routeTurn({ message: "교감 선생님 내일 일정 알려 줘" });
    expect(route.families).toContain("schedule");
    const deps = workDepsOf(route);
    expect(deps.work).not.toContain("schedule");
    expect(deps.reads).toContain("schedule");
  });
  test("일정을 시키면 쓰기 갈래 그대로", () => {
    const deps = workDepsOf(routeTurn({ message: "다음 주 월요일 회의 일정 잡아 줘" }));
    expect(deps.work).toContain("schedule");
  });
  test("앞에서 일정을 시켰으면 묻는 말에도 쓰기 갈래를 남긴다", () => {
    const history = [{ role: "user", content: "다음 주 월요일 회의 일정 잡아 줘" }, { role: "assistant", content: "몇 시로 할까요?" }];
    const deps = workDepsOf(routeTurn({ message: "그날 일정 뭐 있는지 알려 줘", history }));
    expect(deps.work).toContain("schedule");
  });
});

describe("점수·메모를 적어 준 글 부탁은 평가 표를 읽는 스킬로 바로 넘기지 않는다(#3223)", () => {
  const given = [
    "세 학생의 결과를 한 명씩 학부모님께 알릴 글로 써 줘. 2학년 과학 「에너지 전환」 수행평가 결과야.",
    "초은: 1번 20점, 2번 20점, 3번 30점, 합계 70점.",
    "우진: 1번 15점, 2번 20점, 3번 25점, 합계 60점. 관찰 메모: 실험 중 안전 수칙을 먼저 확인했습니다.",
    "지우: 1번 25점, 2번 25점, 3번 30점, 합계 80점. 관찰 메모: 풍력 발전기 모형을 직접 설계했습니다.",
  ].join("\n\n");
  test.each([given, given.replace("수행평가 결과", "세특에 쓸 평가 결과"), given.replaceAll("\n\n", " ")])("모델이 정한다: %#", (message) => {
    expect(routeTurn({ message }).skill).toBeNull();
  });
  test("시험 이름 「수행평가」만 나온 부탁도 모델이 정하고, 평가 글 부탁은 전처럼 바로 넘긴다", () => {
    expect(routeTurn({ message: "수행평가를 못 본 학생 학부모님께 알릴 글 써 줘" }).skill).toBeNull();
    expect(routeTurn({ message: "2학년 과학 세특 비어 있는 학생 초안 만들어 줘" }).skill).toBe("evaluation-draft");
    expect(routeTurn({ message: "멘토평가 써 줘" }).skill).toBe("evaluation-draft");
  });
  test("평가 화면이나 평가 칩에서는 적어 준 자료로도 그 스킬이 쓴다", () => {
    const message = given.replace("수행평가 결과", "세특 초안");
    expect(routeTurn({ message, pageContext: { pageType: "evaluation", syllabusId: "s1" } }).skill).toBe("evaluation-draft");
    expect(routeTurn({ message, chip: { id: "evaluation-draft" } }).skill).toBe("evaluation-draft");
  });
});
