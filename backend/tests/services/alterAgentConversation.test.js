import { prepareAlterAgentCall } from "../../src/services/alterAgent.js";

const base = { academyId: "acad", user: { _id: "u1" }, academy: {}, season: { _id: "s".repeat(24) }, message: "일정 추가해 줘", loadImages: async () => [] };

describe("#1306 에이전트 턴은 저장되는 대화 id를 안다", () => {
  test("서버가 정한 대화 id가 ctx에 실려 확인 카드·작업 사본이 대화에 묶인다", () => {
    const id = "c".repeat(24);
    expect(prepareAlterAgentCall({ ...base, context: { conversationId: id } }).ctx.conversationId).toBe(id);
    expect(prepareAlterAgentCall({ ...base, context: { conversationId: "엉뚱한 값" } }).ctx.conversationId).toBe("");
    expect(prepareAlterAgentCall({ ...base, context: {} }).ctx.conversationId).toBe("");
  });
});

describe("이어지는 대화가 앞에서 준 자료를 잃지 않는다(#2830)", () => {
  test("가장 최근에 길게 붙여 넣은 사용자 말은 통째로, 그보다 앞의 긴 말은 줄여 넘긴다", () => {
    const long = (mark) => `${mark}${"가".repeat(15000)}끝`;
    const history = [{ role: "user", content: long("먼저") }, { role: "assistant", content: "답" }, { role: "user", content: long("나중") }, { role: "assistant", content: "답" }];
    const { input } = prepareAlterAgentCall({ ...base, history });
    expect(input.history[0].content).toHaveLength(4000);
    expect(input.history[2].content).toBe(long("나중"));
  });
});

describe("앞서 만든 문서 여럿을 함께 넘긴다(#2884)", () => {
  test("합친 길이 안에서 최근 것부터 온전히 두고, 넘친 오래된 문서만 줄인다", () => {
    const doc = (name, size) => ({ role: "assistant", content: `[작성한 문서「${name}」. 버튼]\n${"가".repeat(size)}끝` });
    const { input } = prepareAlterAgentCall({ ...base, history: [doc("하나", 11000), doc("둘", 6000), doc("셋", 11000)] });
    expect(input.history.map((row) => row.content.endsWith("끝"))).toEqual([false, true, true]);
    expect(input.history[0].content).toHaveLength(4000);
  });
});

describe("첨부 파일은 데이터 칸과 계산 도구로 간다(#2830)", () => {
  test("서버가 읽은 파일이 있으면 화면이 보낸 앞부분 대신 그것을 싣는다", () => {
    const turnFiles = [{ name: "표.xlsx", text: "이름,점수\n가온,9", carried: false }];
    const { input } = prepareAlterAgentCall({ ...base, context: { sourceText: "### 표.xlsx\n이름", turnFiles } });
    expect(input.files).toBe(turnFiles);
    expect(input.pageData).toContain("이번에 첨부한 파일 「표.xlsx」");
    expect(input.pageData).not.toContain("화면에서 함께 보낸 글");
  });
});
