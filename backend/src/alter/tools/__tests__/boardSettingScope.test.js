import changeSetting from "../defs/changeSetting.tool.js";
import findSettings from "../defs/findSettings.tool.js";
import { boardScoped, boardTwinLine, getSetting } from "../lib/settingsCatalog.js";

// 2026-12-12 햇살중: 보드 화면에서 "이 보드 채팅은 안 쓰니까 꺼 줘"가 학교 채팅 기능(학교 전체) 카드가 됐다.
describe("보드 채팅·알림은 학교 설정이 아니라 그 보드 설정", () => {
  test("보드를 말했거나 보드 화면이면 보드 쪽, 학교를 말하면 학교 쪽", () => {
    expect(boardScoped({ userMessage: "이 보드 채팅은 안 쓰니까 꺼 줘" })).toBe(true);
    expect(boardScoped({ userMessage: "채팅 꺼 줘", pageContext: { boardId: "b1" } })).toBe(true);
    expect(boardScoped({ userMessage: "학교 전체 채팅 꺼 줘", pageContext: { boardId: "b1" } })).toBe(false);
    expect(boardScoped({ userMessage: "채팅 기능 꺼 줘" })).toBe(false);
  });

  test("설정 찾기는 학교 채팅을 빼고 manage_board로 돌린다", async () => {
    const result = await findSettings.handler({ userMessage: "이 보드 채팅은 안 쓰니까 꺼 줘", pageContext: { boardId: "b1" } }, { query: "채팅" });
    expect(result.settings).toEqual([]);
    expect(result.summary).toBe(boardTwinLine(getSetting("school.chatEnabled")));
    expect(result.summary).toMatch(/manage_board edit에서 chat 값/);
  });

  test("설정 바꾸기도 보드 말이면 학교 채팅 카드를 만들지 않는다", async () => {
    const result = await changeSetting.propose({ userMessage: "이 보드 채팅 꺼 줘" }, { setting: "school.chatEnabled", value: "끄기" });
    expect(result.error).toBe("INVALID_INPUT");
    expect(result.summary).toMatch(/「보드 채팅」은 보드마다 따로 있는 설정/);
  });

  test("계획이 고른 도구만 실은 턴에도 manage_board를 열어 이어 하게 하고, 쓸 수 없는 사람에게는 열지 않는다", async () => {
    const turn = (canUse) => {
      const have = new Set(["find_settings"]);
      const turnFacts = { hasTool: (name) => have.has(name), openTool: async (_, name) => void (canUse && have.add(name)) };
      return { ctx: { userMessage: "개발팀 보드의 새 글 알림을 꺼 줘", turnFacts }, have };
    };
    const teacher = turn(true);
    const out = await findSettings.handler(teacher.ctx, { query: "새 글 알림" });
    expect(out).toMatchObject({ redo: true, redoWith: "manage_board" });
    expect(teacher.have.has("manage_board")).toBe(true);
    expect((await findSettings.handler(turn(false).ctx, { query: "새 글 알림" })).redo).toBeUndefined();
  });
});
