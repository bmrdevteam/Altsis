import { runAlterAgent } from "../runAlterAgent.js";
import { loadScreenNote, SCREEN_TOOL } from "../screenPreread.js";

const usage = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 };
const SNAPSHOT = {
  summary: "과학 탐구 보고서 제출 현황 · 대상 3명",
  totalCount: 3,
  items: [
    { title: "강하늘", fields: { 제출: "제출", 점수: "9" } },
    { title: "고바다", fields: { 제출: "미제출", 점수: "" } },
    { title: "서강", fields: { 제출: "미제출", 점수: "" } },
  ],
};
const pageCtx = (chatSnapshot) => ({
  academy: {},
  user: { auth: "teacher" },
  registration: { role: "teacher" },
  screen: { pageType: "sheet", label: "과학 탐구 보고서" },
  pageContext: { pageType: "sheet", label: "과학 탐구 보고서", ...(chatSnapshot ? { chatSnapshot } : {}) },
});

const turnOn = async (message, chatSnapshot) => {
  const offered = [];
  const systems = [];
  await runAlterAgent({
    ctx: pageCtx(chatSnapshot),
    input: { message, memory: "", now: new Date("2026-12-17T01:00:00Z") },
    mode: "chat",
    provider: {
      async generate(turn) {
        offered.push((turn.tools || []).map((tool) => tool.name));
        systems.push(turn.systemInstruction || "");
        return { text: "5명 냈고 3명 안 냈어요.", toolCalls: [], usage };
      },
    },
  });
  return { offered, systems };
};

describe("화면 데이터 미리 읽기", () => {
  test("화면이 데이터를 보내면 턴 앞에 싣고 화면 읽기 도구는 뺀다(한 번의 모델 호출로 답한다)", async () => {
    const { offered, systems } = await turnOn("몇 명 냈고 몇 명 안 냈어?", SNAPSHOT);
    expect(offered[0]).not.toContain(SCREEN_TOOL);
    expect(systems[0]).toContain("<screen_data>");
    expect(systems[0]).toContain("고바다");
    // 겹치는 조건의 셈은 코드 도구로(기준선 r11 ct-screen-filter-count).
    expect(offered[0]).toContain("count_screen_rows");
    expect(systems[0]).toContain("count_screen_rows로 세세요");
  });

  test("화면 데이터가 없으면 예전처럼 도구로 읽는다", async () => {
    const { offered, systems } = await turnOn("몇 명 냈고 몇 명 안 냈어?", null);
    expect(offered[0]).toContain(SCREEN_TOOL);
    expect(offered[0]).not.toContain("count_screen_rows");
    expect(systems[0]).not.toContain("<screen_data>");
  });

  test("긴 데이터는 묻기만 하거나 화면을 가리킬 때만 싣는다", async () => {
    const long = { items: Array.from({ length: 80 }, (_, i) => ({ title: `학생${i}`, fields: { 메모: "가".repeat(40) } })) };
    const tool = { name: SCREEN_TOOL, execute: async () => ({ summary: "목록", pageData: "가".repeat(5000) }) };
    const tools = () => [tool];
    const ctx = { pageContext: { chatSnapshot: long } };
    expect(await loadScreenNote({ ctx, message: "이번 주 회의 일정 넣어 줘", tools: tools() })).toBe("");
    const kept = tools();
    expect(await loadScreenNote({ ctx, message: "이 목록에서 몇 명이야?", tools: kept })).toContain("<screen_data>");
    expect(kept).toEqual([]);
  });

  test("잘린 데이터나 화면 주소가 든 데이터는 도구 쪽에 맡긴다", async () => {
    const ctx = { pageContext: { chatSnapshot: SNAPSHOT } };
    const cut = { name: SCREEN_TOOL, execute: async () => ({ summary: "목록", pageData: "가", pageDataTruncated: true }) };
    const urls = { name: SCREEN_TOOL, execute: async () => ({ summary: "목록", pageData: "가", sourceUrls: ["https://altsis.org/x"] }) };
    expect(await loadScreenNote({ ctx, message: "몇 명이야?", tools: [cut] })).toBe("");
    expect(await loadScreenNote({ ctx, message: "몇 명이야?", tools: [urls] })).toBe("");
  });
});
