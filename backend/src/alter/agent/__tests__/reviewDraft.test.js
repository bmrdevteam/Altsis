import { parseReview, reviewDraft, reviewTarget } from "../reviewDraft.js";
import { runAlterAgent } from "../runAlterAgent.js";

const BODY =
  "학부모님께 안녕하십니까. 12월 20일 오후 3시에 학부모 상담을 진행합니다. 상담을 원하시는 분은 담임 선생님께 연락해 주시기 바랍니다. 감사합니다.";
const FIXED =
  "학부모님께 안녕하십니까. 학부모 상담 일정은 추후 안내드리겠습니다. 상담을 원하시는 분은 담임 선생님께 연락해 주시기 바랍니다. 감사합니다.";
const doc = { kind: "document", title: "상담 안내", content: BODY };

describe("초안 자체 검토", () => {
  test("문서 본문과 활동 설명만 검토 대상이다", () => {
    expect(reviewTarget(doc)).toEqual({ field: "content", text: BODY });
    expect(reviewTarget({ kind: "activity", description: BODY })).toEqual({ field: "description", text: BODY });
    expect(reviewTarget({ kind: "document", content: "짧음" })).toBeNull();
    expect(reviewTarget({ kind: "form", content: BODY })).toBeNull();
  });

  test("고친 본문을 받고, 지나치게 짧거나 모양이 틀리면 받지 않는다", () => {
    expect(parseReview('{"fixes":0}', BODY)).toEqual({ fixes: 0, notes: [], content: null });
    expect(parseReview(`\`\`\`json\n${JSON.stringify({ fixes: 1, notes: ["날짜"], content: FIXED })}\n\`\`\``, BODY)).toEqual({
      fixes: 1,
      notes: ["날짜"],
      content: FIXED,
    });
    expect(parseReview(JSON.stringify({ fixes: 2, content: "짧게" }), BODY)).toBeNull();
    expect(parseReview("검토했습니다", BODY)).toBeNull();
  });

  test("고칠 곳이 있으면 초안을 바꾸고 사고 과정에 몇 곳 고쳤는지 남긴다", async () => {
    const steps = [];
    let system = "";
    const out = await reviewDraft({
      draft: doc,
      request: "학부모 상담 안내 가정통신문 써 줘",
      emit: (_event, data) => steps.push(data.message),
      generate: async (turn) => {
        system = turn.systemInstruction;
        return { text: JSON.stringify({ fixes: 1, notes: ["확정되지 않은 날짜를 추후 안내로"], content: FIXED }) };
      },
    });
    expect(system).toContain("검토자");
    expect(out.draft.content).toBe(FIXED);
    expect(out.draft.title).toBe("상담 안내");
    // 가정통신문 계약으로 빠진 항목을 코드가 찾아 검토 기록에 남긴다.
    expect(out.review).toEqual({
      fixes: 1,
      notes: ["확정되지 않은 날짜를 추후 안내로"],
      missing: ["신청·회신 방법", "학교장 명의"],
    });
    expect(steps).toEqual(["초안을 검토하는 중...", "검토 · 1곳 고침"]);
  });

  test("검토가 실패하면 원래 초안을 그대로 쓴다", async () => {
    const out = await reviewDraft({
      draft: doc,
      request: "x",
      generate: async () => {
        throw new Error("down");
      },
    });
    expect(out.draft).toBe(doc);
    const quiet = await reviewDraft({ draft: doc, request: "x", generate: async () => null });
    expect(quiet).toEqual({ draft: doc, review: null });
  });

  test("대화 에이전트는 만든 문서 초안을 검토해 고친 본문을 돌려준다", async () => {
    let calls = 0;
    const result = await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "상담 안내문 써 줘" },
      mode: "chat",
      tools: [
        {
          name: "write_document",
          label: "문서 작성",
          description: "문서",
          readOnly: true,
          parameters: { type: "object", properties: {} },
          async execute() {
            return { summary: "작성", draft: doc };
          },
        },
      ],
      provider: {
        async generate(turn) {
          calls += 1;
          if (turn.systemInstruction.includes("검토자")) {
            return { text: JSON.stringify({ fixes: 1, content: FIXED }), toolCalls: [] };
          }
          if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "write_document", arguments: {} }] };
          return { text: "작성했어요.", toolCalls: [] };
        },
      },
    });
    expect(result.draft.content).toBe(FIXED);
    expect(result.draftReview).toEqual({ fixes: 1, notes: [], missing: ["대상", "방법·절차"] });
  });

  test("검토자는 계약에서 빠진 항목과 오늘 날짜·소속 학교를 받는다", async () => {
    let user = "";
    const minutes = {
      kind: "document",
      title: "교과협의회 회의록",
      content: "# 교과협의회 회의록\n\n- 일시: 12월 15일\n- 안건: 평가 계획\n\n평가 계획을 논의하고 수행평가 비율을 40%로 결정했다. 학년별 평가 시기와 채점 기준표 공유 방식도 함께 이야기했다.",
    };
    await reviewDraft({
      draft: minutes,
      request: "오늘 교과협의회 회의록 정리해 줘",
      facts: { today: "2026. 12. 11. (금)", schoolName: "별빛학교" },
      generate: async (turn) => {
        user = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(user).toContain("<facts>\n오늘: 2026. 12. 11. (금)\n소속 학교: 별빛학교\n</facts>");
    expect(user).toContain("회의록에 빠진 항목: 장소, 참석자, 할 일 표(할 일 | 담당 | 기한), 다음 회의");
    expect(user).not.toContain("일시,");
  });

  test("계약이 없는 문서와 활동에는 빠진 항목을 넘기지 않는다", async () => {
    let user = "";
    await reviewDraft({
      draft: { kind: "document", title: "봄 시", content: BODY },
      request: "봄에 관한 글 써 줘",
      generate: async (turn) => {
        user = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(user).not.toContain("<missing>");
    expect(user).not.toContain("<facts>");
  });
});
