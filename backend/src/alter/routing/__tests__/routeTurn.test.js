import { routeTurn, workDepsOf } from "../routeTurn.js";
import { boardWorkDeps, boardWorkFamilies, dispatchSkillForMessage, matchDispatchIntent } from "../rules/intent.js";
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
        skill: dispatchSkillForMessage(one.message, null),
        intent: matchDispatchIntent(one.message),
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
});
