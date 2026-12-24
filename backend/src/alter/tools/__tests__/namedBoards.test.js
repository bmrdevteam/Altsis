/**
 * 말한 보드의 주소(#1189 17라운드): 검색이 보드 행을 못 잡아도 주소는 코드가 준다.
 */
jest.mock("../../policy/access.js", () => ({ resolveAlterContext: jest.fn(async () => ({})) }));

import searchSchoolData from "../defs/searchSchoolData.tool.js";
import { asksAddress, loadBoardAddressSeed, namedBoardAddresses } from "../lib/namedBoards.js";
import { runAgentLoop } from "../../../services/alterAgentProtocol.js";
import { mustSayLines, stated } from "../../core/counts.js";

const DEV = { _id: "6b1dcd3a1d00a5b4e41ed198", name: "Altsis 개발팀" };
const OTHER = { _id: "a".repeat(24), name: "2학년 과학" };
const ctxWith = (extra = {}) => ({
  academyId: "acad",
  user: { _id: "u1", auth: "admin" },
  deps: { loadReadableBoards: async () => [{ board: DEV }, { board: OTHER }] },
  ...extra,
});

describe("namedBoardAddresses", () => {
  test("주소를 묻는 말에 든 보드 이름만 주소를 준다", async () => {
    expect(asksAddress("Altsis 개발팀 보드 주소(링크)를 알려 줘")).toBe(true);
    expect(asksAddress("Altsis 개발팀 보드 글 몇 개야")).toBe(false);
    const out = await namedBoardAddresses(ctxWith(), "Altsis 개발팀 보드 주소(링크)를 알려 줘.");
    expect(mustSayLines(out.mustSay)).toEqual(["「Altsis 개발팀」 보드 주소: /boards/6b1dcd3a1d00a5b4e41ed198"]);
    expect(out.links).toEqual([{ kind: "page", title: "「Altsis 개발팀」 열기", path: "/boards/6b1dcd3a1d00a5b4e41ed198" }]);
    expect(await namedBoardAddresses(ctxWith(), "Altsis 개발팀 글 보여 줘")).toBeNull();
    expect(await namedBoardAddresses(ctxWith(), "없는 보드 주소 알려 줘")).toBeNull();
  });

  test("검색이 맞는 행을 못 잡아도 학사 검색 결과에 그 보드 주소가 남는다", async () => {
    const ctx = ctxWith({
      userMessage: "Altsis 개발팀 보드 주소(링크)를 알려 줘.",
      runReadOnlySearch: async () => ({ text: "", draft: { rowCount: 0 } }),
    });
    const out = await searchSchoolData.handler(ctx, { question: "Altsis 개발팀 보드 주소" });
    expect(mustSayLines(out.mustSay)).toContain("「Altsis 개발팀」 보드 주소: /boards/6b1dcd3a1d00a5b4e41ed198");
    expect(out.links[0].path).toBe("/boards/6b1dcd3a1d00a5b4e41ed198");
    // 검색 자체가 실패해도 주소는 남는다.
    const failed = await searchSchoolData.handler(
      { ...ctx, runReadOnlySearch: async () => Promise.reject(Object.assign(new Error("no table"), { status: 400 })) },
      { question: "Altsis 개발팀 보드 주소" }
    );
    expect(failed.noData).toBe(true);
    expect(mustSayLines(failed.mustSay)).toContain("「Altsis 개발팀」 보드 주소: /boards/6b1dcd3a1d00a5b4e41ed198");
  });

  test("턴 앞 미리 읽기: 제품 안내로 풀어도 주소 노트·바로가기·사실이 남는다(#1189 19라운드)", async () => {
    const seed = await loadBoardAddressSeed(ctxWith(), "Altsis 개발팀 보드 주소 알려 줘.");
    expect(seed.note).toContain("/boards/6b1dcd3a1d00a5b4e41ed198");
    expect(await loadBoardAddressSeed(ctxWith(), "Altsis 개발팀 글 보여 줘")).toBeNull();
    // 보드를 못 읽어도 턴은 이어 간다.
    expect(await loadBoardAddressSeed(ctxWith({ deps: { loadReadableBoards: async () => Promise.reject(new Error("db")) } }), "Altsis 개발팀 보드 주소")).toBeNull();

    // 모델이 도구 없이(또는 안내만 보고) 사이드바로 찾으라고 답하면 주소를 넣어 다시 쓰게 한다.
    const answers = ["좌측 사이드바의 보드 메뉴에서 찾으실 수 있습니다. 주소는 보드를 열면 보입니다.", "Altsis 개발팀 보드 주소는 /boards/6b1dcd3a1d00a5b4e41ed198 입니다."];
    let turn = 0;
    const generate = async () => ({ text: answers[turn++] ?? "끝", toolCalls: [] });
    const result = await runAgentLoop({ tools: [], serverCtx: {}, userMessage: "Altsis 개발팀 보드 주소 알려 줘.", generate, seed });
    expect(turn).toBe(2);
    expect(result.text).toContain("/boards/6b1dcd3a1d00a5b4e41ed198");
    // 화면에 보내는 바로가기: 글자는 그대로이고 이름의 종류가 옆에 붙는다(다른 언어 화면용, #2728)
    expect(result.links[0]).toEqual({ kind: "page", title: "「Altsis 개발팀」 열기", path: "/boards/6b1dcd3a1d00a5b4e41ed198", i18n: { key: "say.link.open", params: { name: "Altsis 개발팀" } } });
  });
});
