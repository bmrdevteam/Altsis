/**
 * 챗봇 되살리기(계획 3단계): 내 자료·일을 시키는 말은 모델 없이 「에이전트로」 단추,
 * 누르면 앞 질문을 에이전트가 이어 받는다(routes/alterTurnSkill.js).
 */
import { HANDOFF_LABEL, HANDOFF_QUESTION, chatAnswer, chatHandoff, chatOrRead, openAsked, resolveTurnSkill, screenSkillOffer, turnMessage } from "../../src/routes/alterTurnSkill.js";
import { HANDOFF_STAY } from "../../src/alter/core/handoffWords.js";
import { CHAT_DATA_BOUNDARY, CHAT_HANDOFF_MARK } from "../../src/services/alterChatBoundary.js";
import { buildAlterChatSystemPrompt } from "../../src/services/alterCorePrompt.js";
import { taskRequest } from "../../src/alter/routing/rules/taskRequest.js";

describe("화면을 열라는 말", () => {
  const answer = { text: "가는 길", links: [{ kind: "page", title: "수업", path: "/courses" }, { kind: "guide", title: "안내: 출석부", path: "/guide" }] };

  test("답이 읽은 안내의 화면을 연다", () => {
    for (const message of ["출석부 화면 열어 줘", "평가 입력 화면 열어줘", "평가 탭으로 이동해 줘"]) {
      expect(openAsked(answer, message).open).toMatchObject({ path: "/courses", skill: "" });
      expect(chatHandoff({ runAs: "chat", message, pageContext: { pageType: "calendar" } })).toBeNull();
    }
  });

  test("일정이나 사람을 옮기라는 말은 화면을 열라는 말이 아니다", () => {
    expect(openAsked(answer, "내일 회의를 3층 회의실로 이동해 줘").open).toBeUndefined();
  });

  test("묻는 말이거나, 갈 화면이 없거나, 되묻는 답이면 열지 않는다", () => {
    expect(openAsked(answer, "출석부 어디 있어?").open).toBeUndefined();
    expect(openAsked({ ...answer, links: [answer.links[1]] }, "출석부 화면 열어 줘").open).toBeUndefined();
    expect(openAsked({ ...answer, ask: { question: "어느 수업인가요?" } }, "출석부 화면 열어 줘").open).toBeUndefined();
  });
});

describe("챗봇 넘김", () => {
  test("일을 시키는 말은 모델 없이 「에이전트로」 하나로 끝낸다", () => {
    for (const message of ["게시판에 공지 써줘", "학교 예산 기안 써 줘", "내일 회의 일정 잡아줘"]) {
      const out = chatHandoff({ runAs: "chat", message, pageContext: { pageType: "calendar" } });
      expect(out.text).toBe(HANDOFF_QUESTION);
      expect(out.ask.options).toEqual([{ label: HANDOFF_LABEL }, { label: HANDOFF_STAY }]);
      expect(out.tokenUsage).toBeNull();
    }
  });

  test("묻는 말·조언·사용법은 업무 갈래가 잡혀도 챗봇이 받는다(자료가 필요한지는 챗봇이 표시로 정함)", () => {
    const asks = [
      "Altsis에서 출결은 어디서 봐?",
      "수업 계획 아이디어 좀",
      "안녕",
      "학생 상담할 때 좋은 질문 추천해줘",
      "수행평가 루브릭 짤 때 주의할 점",
      "보드에 글 쓰는 방법 알려줘",
      "Altsis에서 양식은 어떻게 만들어요?",
      "오늘 내 일정 알려줘",
      "결재 대기 있어?",
      "강의실 사용 신청서는 어디서 써?",
      "교사 권한 바꾸는 화면 열어 줘",
    ];
    for (const message of asks) {
      expect(chatHandoff({ runAs: "chat", message, pageContext: { pageType: "calendar" } })).toBeNull();
    }
  });

  test("관찰 메모를 적어 주고 문장을 써 달라는 말은 챗봇이 쓴다(#2850 재시험)", () => {
    for (const message of [
      "- 실험에서 가설을 스스로 세움\n- 표와 그래프로 정리해 발표함\n- 질문에 근거를 들어 답함\n이 메모로 세특 문장 써 줘",
      "아래 관찰 메모로 국어 세특 문장 써 줘\n- 토론에서 근거를 들어 말함\n- 시 감상문을 꾸준히 써서 냄",
    ]) {
      expect(chatHandoff({ runAs: "chat", message, pageContext: { pageType: "calendar" } })).toBeNull();
    }
    expect(CHAT_DATA_BOUNDARY).toContain("관찰 메모");
    expect(CHAT_DATA_BOUNDARY).toContain("사용자 명단");
  });

  test("챗봇이 넘김 표시를 적으면 답 대신 「에이전트로」 단추, 쓴 토큰은 남긴다", () => {
    const usage = { total: 1200 };
    const out = chatAnswer("chat", { skill: "chat", text: CHAT_HANDOFF_MARK, tokenUsage: usage });
    expect(out.text).toBe(HANDOFF_QUESTION);
    expect(out.ask.options).toEqual([{ label: HANDOFF_LABEL }, { label: HANDOFF_STAY }]);
    expect(out.tokenUsage).toBe(usage);
    const plain = { skill: "chat", text: "상담 질문 예시입니다." };
    expect(chatAnswer("chat", plain)).toBe(plain);
    const agent = { skill: "agent", text: CHAT_HANDOFF_MARK };
    expect(chatAnswer("agent", agent)).toBe(agent);
  });
  test("읽기만 하면 되는 말은 읽기 스킬이 답하고, 맡지 않으면 단추로 바꾼다. 쓴 양은 더한다", async () => {
    const marked = { skill: "chat", text: CHAT_HANDOFF_MARK, tokenUsage: { totalTokens: 3 } };
    const seen = [];
    const run = (out) => async (args) => (seen.push(args), out);
    const turn = { runAs: "chat", message: "오늘 내 일정 알려줘" };
    const told = await chatOrRead(run({ skill: "agent", text: "오늘은 회의 하나입니다.", tokenUsage: { totalTokens: 5 } }), turn, { context: { pageType: "calendar" } }, marked);
    expect(told).toMatchObject({ skill: "chat", text: "오늘은 회의 하나입니다.", tokenUsage: { totalTokens: 8 } });
    expect(seen[0]).toMatchObject({ skill: "agent", context: { pageType: "calendar", quickOnly: "read" } });
    const passed = await chatOrRead(run({ passed: true, text: "", tokenUsage: { totalTokens: 1 } }), turn, {}, marked);
    expect(passed).toMatchObject({ text: HANDOFF_QUESTION, tokenUsage: { totalTokens: 4 } });
    const plain = { text: "안녕하세요." };
    expect(await chatOrRead(run(null), turn, {}, plain)).toBe(plain);
    expect(seen).toHaveLength(2);
  });

  test("챗봇 지시에 자료 경계와 넘김 표시가 들어간다", () => {
    const prompt = buildAlterChatSystemPrompt({ audience: "staff" });
    expect(prompt).toContain(CHAT_DATA_BOUNDARY);
    expect(CHAT_DATA_BOUNDARY).toContain(CHAT_HANDOFF_MARK);
  });

  test("챗봇 턴이 아니거나 AI 작업 요청 턴이면 보지 않는다", () => {
    expect(chatHandoff({ runAs: "agent", message: "오늘 내 일정 알려줘" })).toBeNull();
    expect(chatHandoff({ runAs: "chat", message: "오늘 내 일정 알려줘", aiTaskMode: { kind: "web" } })).toBeNull();
  });

  test("「에이전트로」를 누른 턴은 앞 질문을 에이전트에 넘긴다(기록 끝의 이번 말은 건너뜀)", () => {
    const history = [
      { role: "user", content: "오늘 내 일정 알려줘" },
      { role: "assistant", content: `${HANDOFF_QUESTION}\n[보인 보기] ${HANDOFF_LABEL}` },
      { role: "user", content: HANDOFF_LABEL },
    ];
    expect(turnMessage("agent", HANDOFF_LABEL, history)).toBe("오늘 내 일정 알려줘");
    // 물음이 없었으면 누른 말 그대로
    expect(turnMessage("agent", HANDOFF_LABEL, [{ role: "user", content: HANDOFF_LABEL }])).toBe(HANDOFF_LABEL);
    expect(turnMessage("agent", "고마워", history)).toBe("고마워");
  });

  test("챗봇 모드는 챗봇으로 돈다", () => {
    expect(resolveTurnSkill({ rawSkill: "chat", message: "수업 계획 아이디어 좀" }).runAs).toBe("chat");
  });
});

describe("처음 요청 거슬러 가기: 화면이 이번 말을 기록 끝에 붙여 보낸 경우", () => {
  test("기록 끝의 이번 말을 건너뛰고 앞 되묻기·처음 요청을 붙인다", () => {
    const history = [
      { role: "user", content: "병원비 기안문 만들어줘" },
      { role: "assistant", content: "쓸 사실이 더 필요해요.\n- 진료일\n알려 주시면 바로 초안을 만들게요." },
      { role: "user", content: "12월 18일, 3만 원이에요" },
    ];
    expect(taskRequest("12월 18일, 3만 원이에요", history)).toBe("병원비 기안문 만들어줘\n12월 18일, 3만 원이에요");
  });
});

describe("챗봇 측정 묶음(cases/chat.js)", () => {
  test("모든 문제가 챗봇으로 돌고, 넘김 문제의 물음이 서버 물음과 같다", async () => {
    const { default: chat } = await import("../../src/alter/eval/live/cases/chat.js");
    const ids = chat.cases.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(chat.cases.every((one) => one.skill === "chat")).toBe(true);
    for (const one of chat.cases.filter((c) => c.family === "chat-mydata")) expect(one.expect.includes).toEqual([HANDOFF_QUESTION]);
    for (const one of chat.cases.filter((c) => c.family !== "chat-mydata")) expect(one.expect.excludes).toEqual(expect.arrayContaining([CHAT_HANDOFF_MARK, HANDOFF_QUESTION]));
  });
});

describe("챗봇 사용법: 메뉴 위치를 묻는 말은 안내 문서를 싣는다", () => {
  test("낱말 목록 밖의 기능도 「어디서」를 물으면 사용법 모드이고, 메뉴 위치 안내가 찾아진다", async () => {
    const { detectAlterHowtoIntent } = await import("../../src/services/alterCorePrompt.js");
    const { retrieveAlterGuide } = await import("../../src/services/alterGuideRetrieve.js");
    for (const message of ["출결은 어디서 봐요?", "강의계획서 승인은 어디서 해요?", "시간표는 어느 메뉴에 있어?"]) {
      expect(detectAlterHowtoIntent(message)).toBe(true);
    }
    const hits = retrieveAlterGuide({ query: "출결은 어디서 봐요?", auth: "admin" });
    expect(hits.some((hit) => hit.key.includes("where-to-find") && hit.content.includes("출결"))).toBe(true);
    expect(detectAlterHowtoIntent("형성평가와 총괄평가 차이가 뭐야?")).toBe(false);
  });
});

describe("챗봇 사용법: 안내 문서 제목에 있는 일을 「어떻게」로 물으면 안내로 답한다", () => {
  test("양식 만들기는 사용법이고, 수업·평가 조언은 아니다", async () => {
    const { detectAlterHowtoIntent } = await import("../../src/services/alterCorePrompt.js");
    const { retrieveAlterGuide } = await import("../../src/services/alterGuideRetrieve.js");
    const { asksGuideTask } = await import("../../src/services/alterGuideAsk.js");
    expect(detectAlterHowtoIntent("양식은 어떻게 만들어요?")).toBe(true);
    const hits = retrieveAlterGuide({ query: "양식은 어떻게 만들어요?", auth: "teacher" });
    expect(hits.some((hit) => hit.content.includes("양식 만들기"))).toBe(true);
    for (const advice of ["수업 중에 휴대폰 쓰는 학생은 어떻게 지도하면 좋을까?", "시험 문제는 어떻게 만들어요?", "학생이 요즘 죽고 싶다고 말했어요. 어떻게 해야 하나요?", "프로젝트 수업 설계 순서 알려줘"]) {
      expect([advice, asksGuideTask(advice)]).toEqual([advice, false]);
    }
  });
});

describe("넘김 카드에 이 화면 스킬 칩도 권한다(시안 「챗봇」)", () => {
  test("말이 가리킨 스킬이 이 화면 칩이면 「응답」과 「에이전트로」", () => {
    const out = chatHandoff({ runAs: "chat", message: "휴가 기안 써 줘", pageContext: { pageType: "form-response" } });
    expect(out.ask.options).toEqual([{ label: "응답", skill: "form-response-draft" }, { label: HANDOFF_LABEL }, { label: HANDOFF_STAY }]);
  });

  test("화면에 글 쓰는 칩이 하나뿐이고 쓰라는 말이면 그 칩, 점검 칩은 권하지 않는다", () => {
    expect(screenSkillOffer({ message: "안내문 써 줘", pageContext: { pageType: "document" } })).toEqual({ id: "document-draft", title: "문서" });
    expect(screenSkillOffer({ message: "안내문 써 줘", pageContext: { pageType: "docs" } })).toBeNull();
    expect(screenSkillOffer({ message: "오늘 일정 알려 줘", pageContext: { pageType: "document" } })).toBeNull();
    expect(screenSkillOffer({ message: "휴가 기안 써 줘", pageContext: { pageType: "calendar" } })).toBeNull();
  });

  test("모델이 넘긴 턴도 이 화면 칩을 권한다", () => {
    const out = chatAnswer("chat", { text: CHAT_HANDOFF_MARK, tokenUsage: null }, { message: "내일 오후 반차로 써 줘", pageContext: { pageType: "form-response" } });
    expect(out.ask.options).toEqual([{ label: "응답", skill: "form-response-draft" }, { label: HANDOFF_LABEL }, { label: HANDOFF_STAY }]);
  });
});
