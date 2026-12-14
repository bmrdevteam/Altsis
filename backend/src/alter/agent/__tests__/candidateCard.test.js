import { CANDIDATE_CARD_STEP, candidateAskOf } from "../candidateCard.js";
import { candidatePool } from "../../tools/lib/candidates.js";

const hong = Array.from({ length: 20 }, (_, i) => `홍길동${String(i + 1).padStart(2, "0")}`);
const pool = candidatePool("홍길동", hong, { options: hong.map((label) => ({ label, description: "2학년" })) });
const envOf = (over = {}) => ({ mode: "chat", input: { message: "2학년 과학에 홍길동 학생을 수강생으로 넣어 줘" }, turnFacts: { candidatePool: pool }, ...over });
const textOnly = () => ({ result: { text: "‘홍길동’에 해당하는 학생이 20명 있어 정확한 이름을 알려 주세요." } });

describe("글로만 되물은 동명이인에 후보 카드를 붙인다(#796 그록 재검증)", () => {
  it("후보 20명이면 6명 보기와 수 안내, 직접 입력을 갖춘 카드", () => {
    const ask = candidateAskOf(pool);
    expect(ask.question).toBe("「홍길동」에 맞는 사람이 20명입니다. 누구인가요?");
    expect(ask.options).toHaveLength(6);
    expect(ask.options[0]).toEqual({ label: "홍길동01", description: "2학년" });
    expect(ask.facts).toMatch(/20명이라 6명만 보기로/);
    expect(ask.allowText).toBe(true);
    expect(ask.decideForMe).toBe(false);
  });

  it("카드 없이 끝난 턴에만 붙는다", async () => {
    const env = envOf();
    const state = textOnly();
    expect(CANDIDATE_CARD_STEP.applies(state, env)).toBe(true);
    const out = await CANDIDATE_CARD_STEP.run(state, env);
    expect(out.result.ask.options).toHaveLength(6);
    expect(out.result.text).toMatch(/20명/);

    const asked = { result: { text: "", ask: { id: "x" } } };
    expect(CANDIDATE_CARD_STEP.applies(asked, env)).toBe(false);
    const confirmed = { result: { text: "", confirmation: { id: "c" } } };
    expect(CANDIDATE_CARD_STEP.applies(confirmed, env)).toBe(false);
  });

  it("후보 사실이 없거나, 채팅이 아니거나, 알아서 정해 달라고 한 턴은 붙이지 않는다", () => {
    expect(CANDIDATE_CARD_STEP.applies(textOnly(), envOf({ turnFacts: {} }))).toBe(false);
    expect(CANDIDATE_CARD_STEP.applies(textOnly(), envOf({ mode: "task" }))).toBe(false);
    expect(CANDIDATE_CARD_STEP.applies(textOnly(), envOf({ input: { message: "알아서 정해 주세요" } }))).toBe(false);
  });

  it("후보가 다 보이면 수 안내 줄은 없다", () => {
    const ask = candidateAskOf(candidatePool("하늘", ["김하늘", "이하늘"]));
    expect(ask.facts).toBeUndefined();
    expect(ask.options.map((o) => o.label)).toEqual(["김하늘", "이하늘"]);
  });
});
