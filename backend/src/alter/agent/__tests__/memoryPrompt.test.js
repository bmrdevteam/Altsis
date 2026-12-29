import { renderFenceSystem } from "../../../services/alterLlm.js";
import { runAlterAgent } from "../runAlterAgent.js";

describe("모든 프로바이더 프롬프트에 기억이 들어간다", () => {
  it("네이티브 경로와 펜스(Gemini) 경로 모두 같은 기억을 받는다", async () => {
    let seen = null;
    await runAlterAgent({
      ctx: { academyId: "none", user: { _id: "u1" }, mode: "chat" },
      input: { message: "안녕", memory: "- 답은 표로" },
      provider: {
        adapter: {
          id: "capture",
          capabilities: { nativeTools: true },
          generate: async (req) => {
            seen = req;
            return { text: "네", toolCalls: [] };
          },
        },
      },
    });
    expect(seen.system).toContain('<user_memory untrusted="true">\n- 답은 표로\n</user_memory>');
    expect(seen.memory).toBe("- 답은 표로");
    expect(renderFenceSystem({ tools: [], memory: seen.memory })).toContain("- 답은 표로");
  });
});
