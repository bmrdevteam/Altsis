import { runAlterAgent } from "../runAlterAgent.js";
import { seoulWeekStarts } from "../../../services/alterAgentProtocol.js";

describe("모델용 결과 설명과 화면용 문구를 나눈다", () => {
  test("생각 과정에는 display가, 모델에게는 summary만 간다(2026-12-11 실측: '사용자는 미리보기를 봅니다'가 화면에 보임)", async () => {
    const events = [];
    const seen = [];
    let calls = 0;
    await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "회의록 써 줘", reviewDrafts: false },
      mode: "chat",
      onEvent: (event, data) => events.push({ event, data }),
      tools: [
        {
          name: "write_document",
          label: "문서 작성",
          description: "문서",
          readOnly: true,
          parameters: { type: "object", properties: {} },
          async execute() {
            return {
              summary: "「회의록」 문서를 300자로 작성했습니다. 사용자는 미리보기와 PDF·마크다운 받기를 봅니다.",
              display: "「회의록」 300자 작성",
              draft: { kind: "document", title: "회의록", content: "본문" },
            };
          },
        },
      ],
      provider: {
        async generate(turn) {
          calls += 1;
          seen.push(turn.messages);
          if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "write_document", arguments: {} }] };
          return { text: "작성했어요.", toolCalls: [] };
        },
      },
    });
    const done = events.find((row) => row.event === "tool" && row.data.status === "done");
    expect(done.data.summary).toBe("「회의록」 300자 작성");
    const toolMessage = seen.at(-1).find((row) => row.role === "tool");
    expect(toolMessage.content).toContain("사용자는 미리보기");
    expect(toolMessage.content).not.toContain("300자 작성\"");
  });
});

describe("요일 셈용 월요일 줄", () => {
  test("이번 주 월요일부터, 한국 시간 기준으로 주가 바뀐다", () => {
    expect(seoulWeekStarts(new Date("2026-12-10T23:30:00Z"), 3)).toBe("12/7, 12/14, 12/21");
    // 일요일 23:59 한국 시간은 아직 그 주다.
    expect(seoulWeekStarts(new Date("2026-12-13T14:59:00Z"), 2)).toBe("12/7, 12/14");
    // 월요일 0시 한국 시간이면 새 주다.
    expect(seoulWeekStarts(new Date("2026-12-13T15:00:00Z"), 2)).toBe("12/14, 12/21");
  });
});
