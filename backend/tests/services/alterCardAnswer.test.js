import { decidesForMe } from "../../src/alter/core/decideForMe.js";
import { pickedWith, withMore } from "../../src/alter/core/cardAnswer.js";
import { encodePlan, planGoFrom } from "../../src/alter/agent/planReply.js";
import { HANDOFF_LABEL, HANDOFF_QUESTION, turnMessage } from "../../src/routes/alterTurnSkill.js";

describe("카드 단추와 함께 쓴 말", () => {
  test("단추만 누르면 빈 말, 함께 쓰면 그 말, 다른 말이면 null", () => {
    expect(pickedWith("진행", "진행")).toBe("");
    expect(pickedWith("진행 — 제목은 짧게", "진행")).toBe("제목은 짧게");
    expect(pickedWith("진행 상황 알려 줘", "진행")).toBeNull();
    expect(withMore("안내문 써 줘", "")).toBe("안내문 써 줘");
  });
  test("계획의 「진행」과 「에이전트로」는 쓴 말을 처음 요청에 잇는다", () => {
    const ref = encodePlan({ steps: [{ tool: "write_document", quote: "안내문" }], reads: [] });
    const history = [{ role: "user", content: "안내문 써 줘" }, { role: "assistant", content: `이렇게 할까요?\n1. 안내문 쓰기\n\n[보인 보기] 진행(ref ${ref})` }];
    expect(planGoFrom("진행", history).request).toBe("안내문 써 줘");
    expect(planGoFrom("진행 — 제목은 짧게", history).request).toBe("안내문 써 줘\n제목은 짧게");
    const handoff = [{ role: "user", content: "일정 넣어 줘" }, { role: "assistant", content: HANDOFF_QUESTION }];
    expect(turnMessage("agent", `${HANDOFF_LABEL} — 3시로`, handoff)).toBe("일정 넣어 줘\n3시로");
  });
  test("「알아서 정해 주세요」에 말을 붙여도 맡기는 말이다", () => {
    expect(decidesForMe("알아서 정해 주세요 — 다만 1학년에 맞는 것으로 골라 주세요")).toBe(true);
  });
});
