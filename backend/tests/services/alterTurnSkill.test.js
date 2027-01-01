import { codeOnlyTurn, filingFirst, filesOnlyTurn, filingAskTurn, isKnownTurnSkill, quickFirst, resolveTurnSkill, screenSkillOffer, turnMessage } from "../../src/routes/alterTurnSkill.js";
import { FILING_ASK_TAIL, materialAddsContent } from "../../src/alter/tools/lib/filingAsk.js";

const ID = "64b000000000000000000001";

describe("resolveTurnSkill", () => {
  test("이미지 스킬은 에이전트 길에서 그림 카드로 끝난다", () => {
    expect(resolveTurnSkill({ rawSkill: "image-draft", message: "가을 운동장" })).toMatchObject({ skill: "image-draft", chipSkill: "", runAs: "agent" });
  });
  test("a custom skill turn runs and is stored as agent, whatever skill came with it", () => {
    for (const rawSkill of ["chat", "syllabus-draft", "class-review", undefined]) {
      expect(resolveTurnSkill({ rawSkill, rawCustomSkillId: ID })).toEqual({
        skill: "agent",
        chipSkill: "",
        customSkillId: ID,
        runAs: "agent",
      });
    }
  });

  test("a custom skill id that is not a 24-hex string is ignored", () => {
    for (const bad of [{ $ne: null }, ["x"], "nope", 5, ""]) {
      const got = resolveTurnSkill({ rawSkill: "chat", rawCustomSkillId: bad });
      expect(got).toMatchObject({ skill: "chat", customSkillId: "", runAs: "chat" });
    }
  });

  test("a school-work chip runs as agent but keeps its own name", () => {
    expect(resolveTurnSkill({ rawSkill: "class-review" })).toEqual({
      skill: "class-review",
      chipSkill: "class-review",
      customSkillId: "",
      runAs: "agent",
    });
  });

  test("응답 초안 칩은 화면에 넣을 재료가 없으면 에이전트가 사용자 말에서 내용을 옮기게 한다(재료 계약)", () => {
    const fields = [{ fieldId: "doc", label: "기안문", type: "docResponse", template: "| 품명 | (작성) |" }];
    const empty = { pageType: "form-response", fields, currentResponses: { doc: "| 품명 | (작성) |" } };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: empty })).toMatchObject({ skill: "form-response-draft", runAs: "agent" });
    // 첨부가 있거나 이미 쓴 칸이 있으면 실행기를 바로 부른다.
    const withFile = { ...empty, attachments: [{ kind: "image", key: "alt/alter/r.png" }] };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: withFile }).runAs).toBe("form-response-draft");
    const written = { ...empty, currentResponses: { doc: "| 품명 | 복사 용지 |" } };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: written }).runAs).toBe("form-response-draft");
    // 바로 앞 답이 채울 칸 되묻기면 이번 말이 그 답이라 바로 만든다.
    const history = [{ role: "assistant", content: "칸에 넣을 내용을 알려 주시면 바로 초안을 만들게요." }];
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: empty, history }).runAs).toBe("form-response-draft");
  });

  test("without a skill it falls back to chat when detection is off", () => {
    expect(resolveTurnSkill({ autoDetectSkill: false, message: "평가 초안 작성해 줘" }).skill).toBe("chat");
  });

  test("chat with autoDetectSkill sent as true routes data and work questions (X01·X02)", () => {
    expect(
      resolveTurnSkill({ rawSkill: "chat", message: "12학년 학생 몇 명이야?", explicitDetect: true }).skill
    ).toBe("search");
    expect(resolveTurnSkill({ rawSkill: "chat", message: "오늘 할 일 알려줘", explicitDetect: true }).runAs).toBe(
      "agent"
    );
  });

  test("chat without an explicit autoDetectSkill stays chat", () => {
    expect(resolveTurnSkill({ rawSkill: "chat", message: "12학년 학생 몇 명이야?" }).skill).toBe("chat");
  });
});

describe("isKnownTurnSkill", () => {
  test("knows catalog modes, the legacy name and school-work chips", () => {
    for (const id of ["chat", "agent", "search", "syllabus-draft", "syllabus-review", "class-review"]) {
      expect(isKnownTurnSkill(id)).toBe(true);
    }
  });

  test("rejects anything else", () => {
    for (const id of ["", "no-such-skill", "CHAT ", "__proto__", "constructor"]) {
      expect(isKnownTurnSkill(id)).toBe(false);
    }
  });
});

describe("응답 칩의 첫 말은 응답 스킬이 먼저 쓴다(2026-12-30 sk-resp-proposal: 에이전트를 거쳐 14 Alt)", () => {
  const turn = { skill: "form-response-draft", runAs: "agent" };
  const args = { skill: "agent", message: "케이블 6개 8,700원씩 품의서 채워 줘", context: {} };
  const ran = async (reply, about = turn, said = args) => {
    const run = jest.fn(async ({ skill }) => (skill === "agent" ? { by: "agent" } : reply));
    return { out: await filingFirst(run, about)(said), skills: run.mock.calls.map(([one]) => one.skill), mayPass: run.mock.calls[0][0].context.mayPass };
  };

  test("스킬이 쓰거나 물으면 거기서 끝난다", async () => {
    expect(await ran({ draft: {} })).toEqual({ out: { draft: {} }, skills: ["form-response-draft"], mayPass: true });
  });

  test("찾아볼 것이 있다고 넘기면 에이전트가 한다", async () => {
    expect(await ran({ passed: true })).toEqual({ out: { by: "agent" }, skills: ["form-response-draft", "agent"], mayPass: true });
  });

  test("이어지는 말·묻는 말·다른 칩은 바로 에이전트다", async () => {
    const history = [{ role: "assistant", content: "초안을 만들었어요." }];
    expect((await ran(null, { ...turn, history })).skills).toEqual(["agent"]);
    expect((await ran(null, turn, { ...args, message: "케이블 6개면 결재가 며칠 걸려?" })).skills).toEqual(["agent"]);
    expect((await ran(null, { skill: "class-review", runAs: "agent" })).skills).toEqual(["agent"]);
  });
});

describe("응답 초안 칩: 화면에도 말에도 재료가 없으면 모델 없이 묻는다(2026-12-21 sk-resp-thin)", () => {
  const leave = {
    pageType: "form-response",
    formTitle: "교직원 휴가 신청",
    fields: [
      { fieldId: "f-date", type: "text", label: "휴가 기간" },
      { fieldId: "f-why", type: "textarea", label: "사유" },
    ],
  };
  const skill = "form-response-draft";

  test("써 달라는 말만 있으면 채울 칸을 묻고 Alt 0", () => {
    const out = filingAskTurn({ skill, message: "휴가 신청서 응답 써 줘", pageContext: leave });
    expect(out.ask.question).toContain(FILING_ASK_TAIL);
    expect(out.ask.facts).toContain("휴가 기간");
    expect(out.tokenUsage).toBeNull();
    expect(out.text).toBe(out.ask.question);
    expect(codeOnlyTurn({ skill, runAs: "agent", message: "이 양식에 맞게 작성 가능한가요?", pageContext: leave })).not.toBeNull();
  });

  test("내용이 있으면 에이전트가 material로 옮긴다(null)", () => {
    expect(filingAskTurn({ skill, message: "다음 주 가족 여행으로 휴가 신청서 써 줘", pageContext: leave })).toBeNull();
    expect(filingAskTurn({ skill, message: "5월 3일부터 이틀 휴가", pageContext: leave })).toBeNull();
  });

  test("한 번만 묻고, 다른 화면·다른 스킬·AI 작업 요청은 보지 않는다", () => {
    const history = [{ role: "assistant", content: `휴가 내용을 ${FILING_ASK_TAIL}` }];
    expect(filingAskTurn({ skill, message: "견본으로 먼저 써 줘", pageContext: leave, history })).toBeNull();
    expect(filingAskTurn({ skill, message: "휴가 신청서 응답 써 줘", pageContext: { ...leave, pageType: "board" } })).toBeNull();
    expect(filingAskTurn({ skill: "document-draft", message: "응답 써 줘", pageContext: leave })).toBeNull();
    expect(codeOnlyTurn({ skill, runAs: "agent", message: "휴가 신청서 응답 써 줘", pageContext: leave, aiTaskMode: { kind: "document" } })).toBeNull();
  });

  test("요청 말 낱말은 재료가 아니다", () => {
    expect(materialAddsContent("휴가 신청서 응답 써 줘", leave)).toBe(false);
    expect(materialAddsContent("이 양식에 맞게 기안 작성 가능한가요?", leave)).toBe(false);
    expect(materialAddsContent("가족 행사로 휴가", leave)).toBe(true);
  });
});

describe("붙인 파일을 넣기만 하는 턴", () => {
  const photo = { kind: "image", name: "단체 사진.jpg", key: "a/alter/s/1.jpg" };
  const page = { pageType: "form-response", filesOnly: true, attachments: [photo] };
  test("모델 없이 대화에 남길 글만 준다", () => {
    for (const skill of ["form-response-draft", "agent"]) {
      expect(codeOnlyTurn({ skill, runAs: skill, message: "사진 넣어 줘", pageContext: page })).toMatchObject({
        skill, text: "첨부한 파일을 양식의 파일 칸에 넣을게요.", said: [{ key: "say.turn.filesOnly" }], draft: null, tokenUsage: null,
      });
    }
  });
  test("앞에서 올린 파일이면 이번 말에 첨부가 없어도 된다", () => {
    expect(filesOnlyTurn({ skill: "agent", pageContext: { ...page, attachments: [], filesEarlier: true } })).toMatchObject({ draft: null });
    expect(filesOnlyTurn({ skill: "agent", pageContext: { ...page, attachments: [] } })).toBeNull();
  });
  test("화면이 정하지 않았거나 올라간 첨부가 없거나 AI 작업이면 보통 턴이다", () => {
    expect(filesOnlyTurn({ skill: "agent", pageContext: { ...page, filesOnly: false } })).toBeNull();
    expect(filesOnlyTurn({ skill: "agent", pageContext: { ...page, attachments: [{ kind: "image", name: "a" }] } })).toBeNull();
    expect(codeOnlyTurn({ skill: "form-response-draft", runAs: "form-response-draft", message: "사진 넣어 줘", pageContext: page, aiTaskMode: { kind: "document" } })).toBeNull();
  });
});

test("칩의 거절 카드에서 「에이전트로」를 누르면 그 칩이 아니라 에이전트가 처음 말을 받는다", () => {
  const asked = "학부모 설명회 안내문 써 줘";
  const history = [
    { role: "user", content: asked },
    { role: "assistant", content: "'문서 점검' 칩은 있는 글을 점검해요. 에이전트로 이어서 할까요?" },
  ];
  const turn = resolveTurnSkill({ rawSkill: "document-review", message: "에이전트로", history, autoDetectSkill: false });
  expect(turn).toMatchObject({ skill: "agent", runAs: "agent" });
  expect(turnMessage(turn.runAs, "에이전트로", history)).toBe(asked);
  expect(resolveTurnSkill({ rawSkill: "document-review", message: "이 글 점검해 줘", history, autoDetectSkill: false }).skill).toBe("document-review");
});

test("못 한다고 한 칩을 넘김 카드가 다시 권하지 않는다", () => {
  const at = { message: "오늘 서울 날씨 검색해서 기록에 넣어 줘", pageContext: { pageType: "archive" } };
  expect(screenSkillOffer(at)).toMatchObject({ id: "archive-draft" });
  expect(screenSkillOffer({ ...at, refusedBy: "archive-draft" })).toBeNull();
});

describe("quickFirst: 챗봇의 일정·설정 말은 묻지 않고 바로 카드", () => {
  const turn = { runAs: "chat", message: "내일 3시 회의 일정 넣어 줘" };
  const ran = (out) => {
    const seen = [];
    return { seen, run: async (args) => (seen.push(args), typeof out === "function" ? out() : out) };
  };

  test("에이전트 길로 일정·설정 스킬만 돌리고, 답은 챗봇 턴으로 남긴다", async () => {
    const { run, seen } = ran({ skill: "agent", text: "카드", confirmation: { id: "c" } });
    expect((await quickFirst(run, turn, { context: { pageType: "calendar" } })).result).toMatchObject({ skill: "chat", confirmation: { id: "c" } });
    expect(seen[0]).toMatchObject({ skill: "agent", context: { quickOnly: true } });
  });

  test("스킬이 맡지 않거나 에이전트를 쓸 수 없으면 예전 길로 가고, 쓴 양은 남긴다", async () => {
    expect(await quickFirst(ran({ passed: true, tokenUsage: { totalTokens: 9 } }).run, turn)).toEqual({ result: null, spent: { totalTokens: 9 } });
    const denied = ran(() => { throw new Error("denied"); });
    expect(await quickFirst(denied.run, turn)).toEqual({ result: null, spent: null });
  });

  test("그림 부탁은 챗봇이든 글쓰기 칩이든 바로 그림 카드를 낸다", async () => {
    const { run, seen } = ran({ skill: "agent", text: "카드", confirmation: { id: "i" } });
    const draw = { message: "까마귀 그림을 그려보세요." };
    expect((await quickFirst(run, { ...draw, runAs: "chat" })).result).toMatchObject({ skill: "chat", confirmation: { id: "i" } });
    expect((await quickFirst(run, { ...draw, runAs: "deck-draft", refusal: { blocked: "generate_image" } }, { skillId: "deck-draft" })).result).toMatchObject({ skill: "agent" });
    expect(seen[1]).toMatchObject({ skill: "agent", skillId: undefined });
    expect((await quickFirst(run, { ...draw, runAs: "chat", refusal: { blocked: "web_search" } })).result).toBeNull();
    expect(seen).toHaveLength(2);
  });

  test("초안 스킬을 고른 화면에서도 이름으로 부른 화면은 모델 없이 연다", async () => {
    const opened = ran({ skill: "agent", text: "화면을 엽니다", links: [] });
    for (const runAs of ["activity-draft", "form-draft", "document-review"]) {
      expect((await quickFirst(opened.run, { runAs, message: "설정 화면 열어 줘" }, { skillId: runAs })).result).toMatchObject({ skill: runAs, text: "화면을 엽니다" });
    }
    expect(opened.seen[0]).toMatchObject({ skill: "agent", skillId: undefined, context: { quickOnly: "open" } });
    expect((await quickFirst(opened.run, { runAs: "activity-draft", message: "설문 활동 하나 만들어 줘" })).result).toBeNull();
    expect(opened.seen).toHaveLength(3);
    expect(await quickFirst(ran({ passed: true }).run, { runAs: "form-draft", message: "없는 것 화면 열어 줘" })).toEqual({ result: null, spent: null });
  });

  test("화면을 열라는 말은 안내 스킬에 맡긴다", async () => {
    const { run, seen } = ran({ skill: "agent", text: "가는 길", links: [] });
    expect((await quickFirst(run, { ...turn, message: "평가 입력 화면 열어 줘" })).result).toMatchObject({ skill: "chat", text: "가는 길" });
    expect(seen[0].context.quickOnly).toBe(true);
  });

  test("학생 기록을 묻는 말은 읽기 스킬이 바로 답한다", async () => {
    const { run, seen } = ran({ skill: "agent", text: "기록이 없습니다." });
    expect((await quickFirst(run, { ...turn, message: "사랑02 학생 기록 보여 줘" })).result).toMatchObject({ skill: "chat", text: "기록이 없습니다." });
    expect(seen[0].context.quickOnly).toBe(true);
  });

  test("이름을 말한 문서는 문서 스킬이 쓰고, 맡지 않으면 챗봇이 받는다(#2847 130묶음)", async () => {
    const message = "중2 이차방정식 쪽지시험 5문항. 20점 만점이고 15분.";
    const { run } = ran({ text: "썼습니다.", draft: { kind: "document", content: "# 쪽지시험" } });
    expect((await quickFirst(run, { ...turn, message })).result).toMatchObject({ skill: "chat", draft: { kind: "document" } });
    expect((await quickFirst(ran({ passed: true }).run, { ...turn, message })).result).toBeNull();
    // 학교 자료를 찾아 읽어야 하는 문서면 빈 글 대신 「에이전트로」를 묻는다. 에이전트를 쓰지 않는 턴에는 묻지 않는다.
    const needs = ran({ passed: true, toAgent: true }).run;
    expect((await quickFirst(needs, { ...turn, message })).result.ask.options.map((one) => one.label)).toContain("에이전트로");
    expect((await quickFirst(needs, { ...turn, message, stop: "off" })).result).toBeNull();
  });

  test("에이전트 턴·다른 말·첨부는 돌려 보지 않는다", async () => {
    const { run, seen } = ran({ passed: true });
    await quickFirst(run, { ...turn, runAs: "agent" });
    await quickFirst(run, { ...turn, message: "상담할 때 좋은 질문 추천해 줘" });
    await quickFirst(run, turn, { context: { attachments: [{ key: "a" }] } });
    expect(seen).toHaveLength(0);
  });
});
