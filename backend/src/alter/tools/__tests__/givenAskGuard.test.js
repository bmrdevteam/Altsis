import { givenSumProblems } from "../../core/givenSums.js";
import { asksForWork } from "../../routing/rules/asksForWork.js";
import askUser from "../defs/askUser.tool.js";
import gradeResponses from "../defs/gradeResponses.tool.js";
import { givenAskFirst, GRADE_HERE } from "../lib/givenAskGuard.js";

const ASK = { question: "어느 쪽인가요?", options: [{ label: "가" }, { label: "나" }], nextTool: "answer" };
const BUY = "이대로 품의 올리려는데 문서로 정리해 줘.\n물감 20세트 × 15,000원 = 300,000원\n스케치북 40권 × 2,800원 = 112,000원\n붓 25개 × 3,600원 = 80,000원\n합계 492,000원, 예산 잔액 480,000원";
const MEMO = "국어 관찰 메모야. 토론에서 상대 근거를 먼저 요약한 뒤 반박했어. 시의 화자를 경험과 연결해 발표했어. 이걸로 세특 문장 바로 써 줘.";
const ESSAYS = "'동물원은 필요한가' 글 채점해 줘. 주장 20, 근거 50, 표현 30.\n[1] 동물원은 필요하다. 멸종 위기 동물을 보호하고 늘릴 수 있기 때문이다.\n[2] 동물원은 없어져야 한다. 동물이 불쌍하기 때문이다.\n[3] 동물원에 갔는데 원숭이가 재미있었다. 또 가고 싶다.";
const ctxOf = (userMessage) => ({ userMessage, turnFacts: {} });

describe("준 자료로 할 수 있는 일은 되묻지 않는다", () => {
  test("틀린 셈은 줄·합계·예산을 모두 찾고, 맞는 셈은 말하지 않는다", () => {
    const found = givenSumProblems(BUY);
    expect(found).toHaveLength(3);
    expect(found[0]).toContain("90,000원");
    expect(found[1]).toContain("502,000원");
    expect(found[2]).toContain("넘는 금액 22,000원");
    expect(givenSumProblems(BUY.replace("= 80,000", "= 90,000").replace("492,000", "502,000").replace("480,000", "600,000"))).toEqual([]);
    expect(givenSumProblems("3 × 4 = 12야?")).toEqual([]);
  });
  test("셈이 틀린 품의·메모로 쓰는 문장은 한 번 돌려보내고, 다시 물으면 카드를 낸다", async () => {
    for (const said of [BUY, MEMO]) {
      const ctx = ctxOf(said);
      expect((await askUser.handler(ctx, ASK)).error).toContain("되묻지 말고");
      expect((await askUser.handler(ctx, ASK)).ask).toBeTruthy();
    }
    expect((await askUser.handler(ctxOf("회의 일정 잡아 줘"), ASK)).ask).toBeTruthy();
  });
  test("붙여 준 글 채점은 학교 활동을 찾지 않고 답에서 한다", async () => {
    const ctx = ctxOf(ESSAYS);
    expect(await gradeResponses.propose(ctx, {})).toMatchObject({ error: "INVALID_INPUT", summary: GRADE_HERE });
    expect((await askUser.handler(ctx, ASK)).error).toBe(GRADE_HERE);
  });
  test("채점·고쳐쓰기를 이름으로만 말한 글 요청은 저장하는 일이 아니다", () => {
    expect(asksForWork("정답표를 비교하는 표와 서술형 채점 주의사항 정리해 줘.")).toBe(false);
    expect(asksForWork("제출한 답 채점해 줘")).toBe(true);
  });
});

test("파일을 읽어 놓고 글을 쓰지 않고 되물으면 한 번 돌려보낸다(feat2 mt-letter)", () => {
  const ask = (message, sources) => givenAskFirst({ message, turnFacts: { untrustedSources: sources } });
  expect(ask("드라이브에 있는 현장학습 계획을 보고 보호자에게 보낼 안내문 써 줘", ["read_materials"])?.summary).toContain("파일의 날짜·장소·값 그대로");
  expect(ask("보호자에게 보낼 안내문 써 줘", [])).toBeNull();
  expect(ask("드라이브에서 현장학습 계획 찾아 줘", ["read_materials"])).toBeNull();
});

test("이 대화에 웹 앱이 있으면 방식을 되묻지 않고 앱에 넣게 한 번만 돌려보낸다", async () => {
  const ctx = { userMessage: "오늘 읽을 분량도 보여 줘", turnFacts: {}, pageContext: { priorWebApp: { title: "성경읽기", html: "<html></html>", version: 1 } } };
  expect((await askUser.handler(ctx, ASK)).error).toContain("edit_web_app");
  expect((await askUser.handler(ctx, ASK)).error).toBeUndefined();
  expect((await askUser.handler({ ...ctx, turnFacts: {}, pageContext: {} }, ASK)).error).toBeUndefined();
});
