import useSkill, { USE_SKILL_IDS, unknownSkillText } from "../defs/useSkill.tool.js";
import writeDocument from "../defs/writeDocument.tool.js";
import { listCapabilities } from "../../skills/catalog.js";
import { makersOf } from "../../core/makers.js";

// 2026-12-19 테트리스 사례: skillId가 아무 글자나 받아 모델이 없는 스킬을 지어 불렀고 「요청한 기능을 찾지 못했습니다」를
// 받은 뒤 한 번은 못 한다고, 한 번은 업무 갈래를 넷 연 뒤 문서를 만들었다. 고를 수 있는 id만 받고, 그래도 들어온
// 없는 id에는 결과물을 만드는 도구로 되돌린다.
describe("use_skill이 고를 수 있는 스킬", () => {
  test("dispatch 갈래 능력과 같은 목록이다", () => {
    const dispatch = listCapabilities()
      .filter((item) => item.channel === "dispatch")
      .map((item) => item.id);
    expect([...USE_SKILL_IDS].sort()).toEqual([...new Set(dispatch)].sort());
  });

  test("입력 형식이 없는 id를 거른다", () => {
    expect(useSkill.input.safeParse({ skillId: "tetris-game", request: "x", material: "" }).success).toBe(false);
    expect(useSkill.input.safeParse({ skillId: "document-draft", request: "x", material: "" }).success).toBe(true);
  });

  test("없는 id가 들어오면 실린 결과물 도구로 되돌린다", async () => {
    const makers = makersOf([writeDocument]);
    expect(makers.map((one) => one.name)).toEqual(["write_document"]);
    const out = await useSkill.handler(
      { skillGate: {}, userMessage: "테트리스 게임 만들어 줘", pageContext: {}, turnFacts: { makers: () => makers } },
      { skillId: "game-maker", request: "테트리스" }
    );
    expect(out).toMatchObject({ redo: true, redoWith: "write_document", readOnly: true });
    expect(out.summary).toBe(unknownSkillText("game-maker", makers));
    expect(out.summary).toContain("write_document");
    expect(out.summary).not.toContain("찾지 못했습니다");
  });

  test("결과물 도구가 없으면 되돌리지 않고 까닭을 말하게 한다", async () => {
    const out = await useSkill.handler({ skillGate: {}, userMessage: "x", pageContext: {} }, { skillId: "nope", request: "x" });
    expect(out.redo).toBeUndefined();
    expect(out.error).toContain("nope");
  });
});
