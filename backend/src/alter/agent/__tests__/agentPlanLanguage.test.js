/**
 * 계획 카드의 글도 이번 턴의 언어를 따른다(시험 386: 영어 부탁에 한국어 「시험용 보드 하나 삭제」).
 * 한국어 턴에는 언어 줄이 없어 계획 프롬프트가 글자까지 그대로다.
 */
import { makePlan, planCatalog, planSystem } from "../agentPlan.js";
import { turnLanguageLine } from "../turnLanguage.js";

const tools = [{ name: "delete_board", description: "보드 삭제", readOnly: false }];
const systemFor = async (message) => {
  let system = "";
  await makePlan({
    message,
    history: [],
    pageContext: null,
    tools,
    languageNote: turnLanguageLine({ ctx: {}, input: { message } }),
    complete: async (req) => {
      system = req.system;
      return { text: "{}" };
    },
  });
  return system;
};

describe("계획 호출의 언어 줄", () => {
  test("한국어 턴: 계획 프롬프트는 전과 같다", async () => {
    expect(await systemFor("시험용 보드를 지워 줘")).toBe(planSystem(planCatalog(tools)));
  });

  test("영어 턴: 프롬프트 끝에 언어 줄이 붙고 계획 카드의 글도 영어로 쓰라고 한다", async () => {
    const system = await systemFor("Delete the test board for me please.");
    expect(system.startsWith(planSystem(planCatalog(tools)))).toBe(true);
    expect(system).toMatch(/plan card.*plan text in English too/);
  });

  test("언어 줄을 주지 않으면 전과 같다", async () => {
    let system = "";
    await makePlan({ message: "Delete the board", history: [], pageContext: null, tools, complete: async (req) => ((system = req.system), { text: "{}" }) });
    expect(system).toBe(planSystem(planCatalog(tools)));
  });
});
