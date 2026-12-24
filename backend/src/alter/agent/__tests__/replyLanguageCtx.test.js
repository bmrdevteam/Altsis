// 이번 턴에 답할 언어(agent/turnLanguage.js)가 도구 문맥(ctx.replyLanguage)까지 닿는지 본다.
// 안내 검색이 이 값으로 그 언어판 문서를 고른다(tools/defs/searchProductGuide.tool.js, tests/services/alterGuideLocale.test.js).
import { runAlterAgent } from "../runAlterAgent.js";

describe("도구가 받는 답할 언어", () => {
  test("턴: 영어로 물으면 도구가 답할 언어를 받고, 한국어로 물으면 한국어다", async () => {
    const seen = async (message) => {
      let language = "none";
      let calls = 0;
      await runAlterAgent({
        ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
        input: { message },
        mode: "chat",
        tools: [
          {
            name: "search_product_guide",
            label: "제품 안내",
            description: "안내",
            readOnly: true,
            parameters: { type: "object", properties: {} },
            async execute(ctx) {
              language = ctx.replyLanguage;
              return { summary: "안내 1건", hits: [] };
            },
          },
        ],
        provider: {
          async generate() {
            calls += 1;
            if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "search_product_guide", arguments: {} }] };
            return { text: "ok", toolCalls: [] };
          },
        },
      });
      return language;
    };
    expect(await seen("How do I request approval for a field trip form?")).toBe("en");
    expect(await seen("결재는 어디서 올려요?")).toBe("ko");
  });
});
