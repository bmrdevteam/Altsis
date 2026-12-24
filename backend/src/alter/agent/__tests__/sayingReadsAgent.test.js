/**
 * 에이전트 쪽이 만드는 화면 글의 종류(core/sayingReads.js): 후보가 많을 때의 질문 카드, 「다시 하는 중」 단계 줄.
 * 글자는 그대로이고 다른 언어 화면용 종류만 붙는다(계약의 나머지는 tools/__tests__/sayingReads.test.js).
 */
import { SAYINGS } from "../../core/sayings.js";
import { withSaid } from "../../core/thinkingSteps.js";
import { candidateAskOf } from "../candidateCard.js";
import { FINAL_CHECKS } from "../finalChecks.js";

const filled = (kind) => SAYINGS[kind.key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(kind.params[name] ?? ""));

describe("에이전트가 만드는 화면 글의 종류", () => {
  test("후보가 많은 질문 카드: 물음·사실 줄의 틀이 글과 같은 글자다", () => {
    const who = candidateAskOf({ query: "김", total: 9, more: false, options: [{ label: "김가(1)" }, { label: "김나(2)" }] });
    expect(who.question).toBe("「김」에 맞는 사람이 9명입니다. 누구인가요?");
    expect(who.facts).toBe("「김」 후보가 9명이라 2명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.");
    expect(filled(who.i18n.question)).toBe(who.question);
    expect(filled(who.i18n.facts)).toBe(who.facts);
    expect(candidateAskOf({ total: 40, more: true, options: [{ label: "가" }, { label: "나" }] }).i18n).toEqual({
      question: { key: "read.ask.whoMore", params: { total: 40 } },
      facts: { key: "read.ask.poolCutMore", params: { total: 40, n: 2 } },
    });
  });

  test("「다시 하는 중」 단계 줄: 도구 id가 값으로 실린다(화면이 그 언어의 도구 이름을 끼운다)", () => {
    const redo = FINAL_CHECKS.find((one) => one.id === "redo").check("", { pendingRedo: { name: "write_document", label: "문서 작성", next: "" } });
    expect(redo.step).toBe("문서 작성 다시 하는 중…");
    expect(withSaid("step", { message: redo.step }).i18n).toEqual({ key: "think.redo", params: { tool: "write_document" } });
  });
});
