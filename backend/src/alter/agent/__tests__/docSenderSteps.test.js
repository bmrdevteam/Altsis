import { OUTCOME_STEP } from "../outcomeCheck.js";
import { POST_STEPS } from "../postProcess/index.js";

const send = POST_STEPS.find((step) => step.name === "document-sender");
const schoolName = "시험용 햇살중학교";
const envOf = (message, before = []) => ({
  mode: "chat", schoolName, now: new Date("2026-12-28T03:00:00Z"), writeTools: [], ctx: { user: { userName: "김가온" } },
  input: { message, history: before.map((content) => ({ role: "user", content })) },
});
const run = async (env, title, content) => {
  const state = { result: { text: "문서를 만들었습니다. 미리보기 카드에서 보시고 받을 수 있습니다.", draft: { kind: "document", title, content }, steps: [], evidence: [] } };
  await OUTCOME_STEP.run(send.run(state, env), env);
  return state.result;
};

describe("보내는 학교를 넣고 알리는 단계", () => {
  test("결재를 다른 학교 이름으로 부탁한 대화의 안내문은 그 학교장으로 나간다", async () => {
    const env = envOf("학생 안내문으로도 만들어 줘", ["푸른솔고등학교 걷기 대회 내부결재 써 줘"]);
    const { draft, text } = await run(env, "푸른솔고등학교 걷기 대회 안내문", "걷기 대회를 엽니다.\n\n시험용 햇살중학교장");
    expect(draft.content).toBe("걷기 대회를 엽니다.\n\n푸른솔고등학교장");
    expect(text).not.toContain("로그인한 계정");
  });
  test("학교급이 다른 안내문은 로그인한 학교로 맺지 않고 답에서 알린다", async () => {
    const { draft, text } = await run(envOf("고등학교 기숙사 안내문 써 줘"), "기숙사 안내문", "취침은 23:00입니다.");
    expect(draft.content).not.toContain(schoolName);
    expect(text).toContain("보내는 학교 이름은 말씀이 없어");
  });
  test("우리 학교 안내문에는 덧붙이는 말이 없다", async () => {
    const { text } = await run(envOf("기숙사 안내문 써 줘"), "기숙사 안내문", "취침은 23:00입니다.");
    expect(text).not.toContain("로그인한 계정");
  });
  test("앞 문서가 「햇살중학교」라고 썼으면 고친 문서의 제목과 본문도 그대로 둔다(#3223 151묶음)", async () => {
    const env = envOf("일시는 1월 5일 화요일 오후 3시, 장소는 교무실이야.");
    env.input.history = [
      { role: "user", content: "햇살중학교 회의록 써 줘." },
      { role: "assistant", content: "회의록 초안을 만들었습니다.\n[작성한 문서「햇살중학교 회의록」]\n# 햇살중학교 회의록\n\n- 일시: (선생님이 채움)\n- 장소: (선생님이 채움)" },
    ];
    const { draft } = await run(env, "햇살중학교 회의록", "# 햇살중학교 회의록\n\n- 일시: 2027년 1월 5일(화) 오후 3시\n- 장소: 교무실");
    expect([draft.title, draft.content.split("\n")[0]]).toEqual(["햇살중학교 회의록", "# 햇살중학교 회의록"]);
  });
});
