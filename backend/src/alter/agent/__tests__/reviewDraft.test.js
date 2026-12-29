import { jest } from "@jest/globals";
import { askLineFor, languageChanged, parseReview, reviewDraft, reviewTarget } from "../reviewDraft.js";
import { docSpec } from "../../core/docContracts.js";
import { revisesDoc } from "../../core/draftEdit.js";
import { runAlterAgent } from "../runAlterAgent.js";

const BODY =
  "학부모님께 안녕하십니까. 12월 22일 오후 3시에 학부모 상담을 진행합니다. 상담을 원하시는 분은 담임 선생님께 연락해 주시기 바랍니다. 감사합니다.";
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

  test("겪은 일의 기록으로 쓴 글이면 규칙 검사가 깨끗해도 검토에 할 일을 싣는다", async () => {
    let asked = "";
    const generate = async ({ messages }) => { asked = messages[0].content; return { text: '{"fixes":0}' }; };
    const draft = { kind: "document", title: "읽기 자료", content: "우리는 강낭콩을 키웠어요. 싹이 났어요. ".repeat(6) };
    await reviewDraft({ draft, request: "읽기 자료 써 줘", generate, facts: { lived: true } });
    expect(asked).toContain("<lived>");
    asked = "";
    await reviewDraft({ draft, request: "읽기 자료 써 줘", generate, facts: {} });
    expect(asked).not.toContain("<lived>");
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
      request: "학부모 상담 신청 안내 가정통신문 써 줘",
      emit: (_event, data) => steps.push(data.message),
      generate: async (turn) => {
        system = turn.systemInstruction;
        return { text: JSON.stringify({ fixes: 1, notes: ["확정되지 않은 날짜를 추후 안내로"], content: FIXED }) };
      },
    });
    expect(system).toContain("검토자");
    expect(out.draft.content).toBe(FIXED);
    expect(out.draft.title).toBe("상담 안내");
    // 가정통신문 계약으로 빠진 항목을 코드가 찾는다. 신청 방법은 사용자만 아는 사실이라 묻는다.
    expect(out.review).toEqual({
      fixes: 1,
      notes: ["확정되지 않은 날짜를 추후 안내로"],
      ask: ["신청·회신 방법"],
      language: "ko",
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
    // 신청을 말하지 않은 안내문에는 '방법·절차'를 찾지 않는다.
    expect(result.draftReview).toEqual({ fixes: 1, notes: [] });
    expect(result.text).toBe("작성했어요.");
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
    expect(user).toContain("<today>\n2026. 12. 11. (금)\n</today>");
    // 회의록은 발행일·발신을 쓰는 문서가 아니다(2026-12-11 실측: 회의록·수업 계획안에 '발신: 학교').
    expect(user).not.toContain("<signature>");
    expect(user).toContain("<language>ko</language>");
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

describe("문서 사양을 따르는 검토", () => {
  const LETTER =
    "학부모님께 안녕하십니까. 12월 22일 오후 3시에 학부모 상담을 진행합니다. 상담 신청은 담임 선생님께 문자로 해 주시기 바랍니다. 감사합니다.";

  test("가정통신문은 서명 정보를 받고, 모르는 문의처는 본문에 넣지 않고 묻는다", async () => {
    let user = "";
    const out = await reviewDraft({
      draft: { kind: "document", title: "상담 주간 가정통신문", content: LETTER },
      request: "학부모 상담 주간 가정통신문 써 줘. 신청은 담임에게 문자로",
      facts: { today: "2026. 12. 11. (금)", schoolName: "별빛학교" },
      generate: async (turn) => {
        user = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(user).toContain("<signature>\n소속 학교: 별빛학교\n</signature>");
    expect(user).toContain("가정통신문에 빠진 항목: 발신 학교 이름(별빛학교)");
    expect(user).not.toContain("문의처");
    expect(out.review).toEqual({ fixes: 0, notes: [], ask: ["문의처"], language: "ko" });
  });

  test("영어 요청은 영어로 검토하고, 짧게 하라는 요청은 항목을 채우라고 하지 않는다", async () => {
    let user = "";
    const out = await reviewDraft({
      draft: {
        kind: "document",
        title: "Early Dismissal",
        content: "Dear parents, school will close early at 1:00 p.m. this Friday because of teacher training. Thank you.",
      },
      request: "Write a short notice to parents: school closes early at 1 pm this Friday for teacher training",
      facts: { schoolName: "별빛학교" },
      generate: async (turn) => {
        user = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(user).toContain("<language>en</language>");
    expect(user).toContain("<brief/>");
    expect(user).not.toContain("<missing>");
    expect(out.review).toEqual({ fixes: 0, notes: [] });
  });

  test("검토가 본문 언어를 바꾸면 받지 않는다(2026-12-11 실측: 영어 공지가 한국어로 바뀜)", () => {
    const english = "Dear parents, school will close early at 1:00 p.m. this Friday because of teacher training.";
    const korean = "학부모님께, 교원 연수로 이번 금요일 오후 1시에 조기 하교합니다. 학생들이 안전하게 귀가하도록 살펴 주세요.";
    expect(languageChanged(english, korean)).toBe(true);
    expect(languageChanged(korean, `${korean} 감사합니다.`)).toBe(false);
    expect(parseReview(JSON.stringify({ fixes: 2, content: korean }), english)).toBeNull();
  });

  test("물을 사실은 답 끝 한 문장으로, 요청한 말로 묻는다", () => {
    expect(askLineFor(null)).toBe("");
    expect(askLineFor({ ask: ["문의처"] })).toBe("문의처를 알려 주시면 문서에 넣어 드릴게요.");
    expect(askLineFor({ ask: ["신청·회신 방법", "문의처"] })).toBe(
      "신청·회신 방법과 문의처를 알려 주시면 문서에 넣어 드릴게요."
    );
    expect(askLineFor({ ask: ["contact details"], language: "en" })).toBe(
      "If you send me the contact details, I'll add it to the document."
    );
  });

  test("#777 한국어로 부탁한 영어 문서는 답을 한국어로 묻는다", () => {
    const review = { ask: ["contact details"], askKo: ["문의처"], language: "en" };
    expect(askLineFor(review, { reply: "ko" })).toBe("문의처를 알려 주시면 문서에 넣어 드릴게요.");
    expect(askLineFor(review, { reply: "en" })).toBe(
      "If you send me the contact details, I'll add it to the document."
    );
  });

  test("대화 에이전트는 물을 사실을 답 끝에 붙인다", async () => {
    let calls = 0;
    const result = await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "학부모 상담 주간 가정통신문 써 줘" },
      mode: "chat",
      tools: [
        {
          name: "write_document",
          label: "문서 작성",
          description: "문서",
          readOnly: true,
          parameters: { type: "object", properties: {} },
          async execute() {
            return { summary: "작성", draft: { kind: "document", title: "상담 주간 가정통신문", content: LETTER } };
          },
        },
      ],
      provider: {
        async generate(turn) {
          calls += 1;
          if (turn.systemInstruction.includes("검토자")) return { text: '{"fixes":0}', toolCalls: [] };
          if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "write_document", arguments: {} }] };
          return { text: "가정통신문을 작성했습니다.", toolCalls: [] };
        },
      },
    });
    expect(result.text).toBe("가정통신문을 작성했습니다.\n\n문의처를 알려 주시면 문서에 넣어 드릴게요.");
  });

  test("문자 한 줄 요청의 짧은 문서는 카드 대신 답으로 준다", async () => {
    let calls = 0;
    const line = "한 해 동안 보내 주신 관심과 협조에 감사드리며, 새해에도 건강과 행복이 가득하시길 바랍니다.";
    const result = await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: { message: "학부모님께 보낼 송년 감사 인사 문자 한 줄만" },
      mode: "chat",
      tools: [
        {
          name: "write_document",
          label: "문서 작성",
          description: "문서",
          readOnly: true,
          parameters: { type: "object", properties: {} },
          async execute() {
            return { summary: "작성", draft: { kind: "document", title: "송년 인사", content: line } };
          },
        },
      ],
      provider: {
        async generate(turn) {
          calls += 1;
          if (turn.systemInstruction.includes("검토자")) throw new Error("검토하지 않아야 함");
          if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "write_document", arguments: {} }] };
          return { text: "「송년 인사」를 작성했습니다.", toolCalls: [] };
        },
      },
    });
    expect(result.draft).toBeNull();
    expect(result.text).toBe(line);
  });
});

describe("수업 계획안 검토(2026-12-11 하루 평가 9번)", () => {
  test("AI용 규칙 문장과 교과 내용 채우기를 검토자에게 넘긴다", async () => {
    let sent = "";
    const content = [
      "## 학습 목표",
      "생물 다양성 보전 방안을 토의한다.",
      "## 유의점",
      "- 관찰 결과에 없는 내용을 사실처럼 단정하지 않고 말하게 한다.",
      "도입 5분, 전개 30분, 정리 10분으로 진행한다.",
    ].join("\n");
    await reviewDraft({
      draft: { kind: "document", title: "생물 다양성 수업 계획안", content },
      request: "2학년 과학 생물 다양성 수업 계획안 만들어 줘",
      generate: async (turn) => {
        sent = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(sent).toContain("<knowledge/>");
    expect(sent).toContain("<leak>\n관찰 결과에 없는 내용을 사실처럼 단정하지 않고 말하게 한다.\n</leak>");
    expect(sent).toMatch(/핵심 개념과 실제 예시/);
  });

  test("수업 계획안 단계 시간 합이 한 차시와 다르면 검토에 알린다", async () => {
    let sent = "";
    const content = [
      "## 학습 목표",
      "생물 다양성 보전 방안을 근거를 들어 제안한다.",
      "## 흐름",
      "| 단계 | 활동 | 시간 |",
      "| 도입 | 관찰 결과 떠올리기 | 5분 |",
      "| 전개 1 | 위협 요인 찾기 | 13분 |",
      "| 전개 2 | 보전 방안 토의 | 15분 |",
      "| 정리 | 출구표 | 7분 |",
    ].join("\n");
    await reviewDraft({
      draft: { kind: "document", title: "생물 다양성 수업 계획안", content },
      request: "2학년 과학 다음 시간 수업 계획안 써 줘",
      facts: { schoolName: "시험용 햇살중학교" },
      generate: async (turn) => {
        sent = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(sent).toContain("<timing>\n단계 시간 합 40분, 한 차시 45분\n</timing>");
  });

  test("이번 턴에 조회한 자료를 <source>로 넘긴다", async () => {
    let sent = "";
    await reviewDraft({
      draft: { kind: "document", title: "학부모 상담 안내", content: `${"12월 14일(월) 16시 50분에 상담이 있습니다. ".repeat(4)}상담 장소는 추후 안내드립니다.` },
      request: "상담 안내문 써 줘",
      facts: { evidence: ['get_calendar: {"summary":"12월 14일 16:50 학부모 상담"}'] },
      generate: async (turn) => {
        sent = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(sent).toContain('<source>\nget_calendar: {"summary":"12월 14일 16:50 학부모 상담"}\n</source>');
  });

  test("받아 놓은 지난 수업 기록은 늘 자료로 넘기고, 쓰지 않았으면 unused로 표시한다", async () => {
    const records = [
      "- (수행평가) 학교 화단의 생물을 관찰해 무당벌레와 진딧물의 관계를 정리함",
      "- (수행평가) 운동장 가장자리 식물 군락을 조사함",
      "- (수행평가) 연못 주변 곤충과 수생 식물을 사진으로 기록함",
    ];
    const generic = [
      "## 학습 목표",
      "관찰 결과를 근거로 보전 방안을 제안한다.",
      "## 흐름",
      "도입 5분: 관찰한 생물과 장소를 떠올린다.",
      "전개 30분: 모둠별로 보전이 필요한 대상을 고르고 근거와 기대 효과를 정리해 발표한다.",
      "정리 10분: 개인별 출구표에 근거와 방안을 한 줄씩 쓴다.",
    ].join("\n");
    const sent = [];
    const run = (content) =>
      reviewDraft({
        draft: { kind: "document", title: "생물 다양성 수업 계획안", content },
        request: "지난 시간 관찰 결과로 수업 계획안 써 줘",
        facts: { schoolName: "시험용 햇살중학교", classRecords: records },
        generate: async (turn) => {
          sent.push(turn.messages[0].content);
          return { text: '{"fixes":0}' };
        },
      });
    await run(generic);
    expect(sent[0]).toContain('<records unused="true">\n- (수행평가) 학교 화단의 생물');
    await run(`${generic}\n예: 화단의 무당벌레, 연못 주변 수생 식물`);
    expect(sent[1]).toContain("<records>\n- (수행평가) 학교 화단의 생물");
    expect(sent[1]).not.toContain("unused");
  });

  test("차시 길이를 아는데 수업 시간을 추후 안내로 비웠으면 알린다", async () => {
    let sent = "";
    const content = [
      "**수업 시간:** (추후 안내)",
      "## 흐름",
      "| 도입 | 관찰 결과 떠올리기 | 5분 |",
      "| 전개 | 보전 방안 토의 | 33분 |",
      "| 정리 | 출구표 | 7분 |",
    ].join("\n");
    await reviewDraft({
      draft: { kind: "document", title: "생물 다양성 수업 계획안", content },
      request: "2학년 과학 다음 시간 수업 계획안 써 줘",
      facts: { schoolName: "시험용 햇살중학교" },
      generate: async (turn) => {
        sent = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(sent).toContain("'수업 시간: (추후 안내)'를 45분으로");
  });
});

describe("정적 검사를 통과한 초안(이음오피스 7)", () => {
  test("코드가 볼 것이 모두 깨끗하면 검토 모델을 부르지 않는다", async () => {
    let called = 0;
    const steps = [];
    const draft = {
      kind: "document",
      title: "체육대회 준비물 안내",
      content: "체육대회 날에는 운동화와 물병을 챙겨 주세요. 모자와 선크림도 함께 준비하면 좋습니다. ".repeat(2),
    };
    const out = await reviewDraft({
      draft,
      request: "체육대회 준비물 안내 써 줘",
      emit: (type, data) => steps.push(data.message),
      generate: async () => {
        called += 1;
        return { text: '{"fixes":0}' };
      },
    });
    expect(called).toBe(0);
    expect(out.draft).toBe(draft);
    expect(out.review).toMatchObject({ fixes: 0, notes: [], checked: "static" });
    expect(steps).toEqual(["검토 · 규칙 검사 통과"]);
  });

  test("자료에 없는 날짜가 있으면 검토 모델에 그 값을 알린다", async () => {
    let sent = "";
    await reviewDraft({
      draft: { kind: "document", title: "체육대회 준비물 안내", content: "5월 14일 체육대회에는 운동화와 물병을 챙겨 주세요. ".repeat(3) },
      request: "체육대회 준비물 안내 써 줘",
      generate: async (turn) => {
        sent = turn.messages[0].content;
        return { text: '{"fixes":0}' };
      },
    });
    expect(sent).toContain("<unsourced>\n요청·자료에서 찾지 못한 값: 5월 14일\n</unsourced>");
  });
});

describe("바꿀 곳만 받는 검토", () => {
  const edits = (list) => JSON.stringify({ fixes: list.length, notes: [], edits: list });
  const first = BODY.slice(0, 12);

  test("바꿀 곳만 적용하고 나머지 글은 그대로 둔다", () => {
    expect(parseReview(edits([{ find: first, replace: `${first}!` }]), BODY).content).toBe(`${first}!${BODY.slice(12)}`.trim());
  });

  test("찾지 못하거나 두 번 나오는 곳은 건너뛰고, 모두 못 찾으면 초안을 그대로 둔다", () => {
    const miss = { find: "초안에 없는 글", replace: "x" };
    expect(parseReview(edits([miss, { find: first, replace: `${first}!` }]), BODY).content).toContain(`${first}!`);
    expect(parseReview(edits([miss]), BODY)).toBeNull();
    const twice = `${BODY}\n${BODY}`;
    expect(parseReview(edits([{ find: first, replace: "x" }]), twice)).toBeNull();
  });

  test("시간 배분은 하나라도 못 찾으면 바꾸지 않는다", () => {
    const list = [{ find: first, replace: `${first}!` }, { find: "없는 줄", replace: "x" }];
    expect(parseReview(edits(list), BODY, "ko", { whole: true })).toBeNull();
  });
});

describe("바꿀 곳만 고친 문서의 검토(2026-12-26 fix76)", () => {
  const kept = "1차시에는 기본 도형으로 반복 무늬를 만들고 짝과 바꾸어 봅니다. ".repeat(4).trim();
  const run = async (added, reply, whole = false) => {
    const sent = [];
    const content = `# 미술 수업 계획안\n\n${kept}\n\n${added}`;
    const out = await reviewDraft({
      draft: { kind: "document", title: "미술 수업 계획안", content },
      request: "평가 기준을 더해 줘. 나머지는 그대로 두고.",
      facts: { prior: whole ? "# 다른 문서" : `# 미술 수업 계획안\n\n${kept}` },
      generate: async (turn) => {
        sent.push(turn.messages[0].content);
        return { text: JSON.stringify(reply) };
      },
    });
    return { out, sent };
  };

  test("더한 줄이 깨끗하면 교과 문서라도 검토 모델을 부르지 않는다", async () => {
    const { out, sent } = await run("- 창의성: 도형을 응용했는지 봅니다.");
    expect(sent).toEqual([]);
    expect(out.review.checked).toBe("static");
  });

  test("절반 넘게 바뀌었으면 전체를 검토한다", async () => {
    const { sent } = await run("- 창의성: 도형을 응용했는지 봅니다.", { fixes: 0 }, true);
    expect(sent).toHaveLength(1);
  });

  test("더한 줄에 의심 값이 있으면 그 줄만 고치고, 그대로 둔 줄을 건드린 검토는 받지 않는다", async () => {
    const line = "- 5월 14일까지 작품을 냅니다.";
    const good = await run(line, { fixes: 1, notes: [], edits: [{ find: "5월 14일까지", replace: "정한 날까지" }] });
    expect(good.sent[0]).toContain(line);
    expect(good.out.draft.content).toContain("정한 날까지 작품을 냅니다.");
    const bad = await run(line, { fixes: 1, notes: [], edits: [{ find: "# 미술 수업 계획안", replace: "# 미술 계획" }] });
    expect(bad.out.draft.content).toContain("# 미술 수업 계획안");
  });

  test("대화 기록의 앞 문서를 견줘 더한 줄만 본다", async () => {
    const before = `# 미술 수업 계획안\n\n${kept}`;
    const systems = [];
    let calls = 0;
    const result = await runAlterAgent({
      ctx: { academy: { webSearchEnabled: false, imageGenEnabled: false } },
      input: {
        message: "문서 끝에 평가 기준을 더해 줘",
        history: [
          { role: "user", content: "미술 수업 계획안 써 줘" },
          { role: "assistant", content: `만들었습니다.\n\n[작성한 문서「미술 수업 계획안」. 사용자 화면의 카드에 있는 버튼: 크게 보기]\n${before}` },
        ],
      },
      mode: "chat",
      tools: [
        {
          name: "write_document",
          label: "문서 작성",
          description: "문서",
          readOnly: true,
          parameters: { type: "object", properties: {} },
          execute: async () => ({ summary: "작성", draft: { kind: "document", title: "미술 수업 계획안", content: `${before}\n\n- 창의성: 도형을 응용했는지 봅니다.` } }),
        },
      ],
      provider: {
        async generate(turn) {
          systems.push(turn.systemInstruction);
          calls += 1;
          if (calls === 1) return { text: "", toolCalls: [{ id: "c1", name: "write_document", arguments: {} }] };
          return { text: "평가 기준을 더했어요.", toolCalls: [] };
        },
      },
    });
    expect(result.draftReview).toMatchObject({ checked: "static" });
    expect(systems.some((text) => text.includes("검토자"))).toBe(false);
  });
});

describe("빠진 항목을 채울 문서인가(2026-12-29 초안 검토가 바꾼 줄 58건)", () => {
  const missingOf = (title, content, request = "써 줘") => docSpec({ title, content, request }).missing;
  test("보고서의 양식·채점표·평가 계획은 보고서가 아니다", () => {
    for (const title of ["고3 탐구 보고서 수행평가 계획", "모둠 보고서 양식", "탐구 보고서 채점표"]) expect(missingOf(title, "내용")).toEqual([]);
    for (const title of ["캠프 결과 보고서", "캠프 결과 보고서 초안", "결과 보고서(2027)"]) expect(missingOf(title, "내용").join()).toContain("개선점");
  });
  test("「2027. 6. 16.」도 일정이고, 여러 차시 계획에는 한 차시의 단계를 요구하지 않는다", () => {
    expect(missingOf("나눔장터 운영 계획", "2027. 6. 16.(수) 운동장")).not.toContain("일정");
    const stages = "도입·전개·정리 단계와 시간";
    expect(missingOf("기후 단원 수업안", "| 1차시 | 열대 |\n| 2차시 | 건조 |")).not.toContain(stages);
    expect(missingOf("기후 수업안", "열대 기후")).toContain(stages);
  });
  test("앞 문서의 새 판이면 항목을 채우라고 하지 않는다", async () => {
    const content = `# 홈질 수업안\n${"준비물은 바늘, 실, 천입니다. ".repeat(8)}`;
    const generate = jest.fn(async () => ({ text: '{"fixes":0}' }));
    const draft = { kind: "document", title: "홈질 수업안", content };
    await reviewDraft({ draft, request: "한 장으로 줄여 줘", generate, facts: { revised: true } });
    await reviewDraft({ draft, request: "수업안 써 줘", generate, facts: {} });
    const [first, second] = generate.mock.calls.map(([call]) => call.messages[0].content);
    expect(first).not.toMatch(/<missing>|<knowledge\/>/);
    expect(second).toContain("<missing>");
    const prior = { title: "초5 실과 수업안", content };
    expect(revisesDoc("한 장으로 줄여 줘", prior, { title: "초등 5학년 실과 수업안", content })).toBe(true);
    expect(revisesDoc("학생 안내문으로도 만들어 줘", prior, { title: "학생 안내문", content })).toBe(false);
  });
});
