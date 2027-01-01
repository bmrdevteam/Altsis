/** 새 문서 한 편만 쓰면 되는 말은 문서 스킬이 하고, 나머지는 예전처럼 에이전트가 한다. */
import {
  delegableKind,
  delegatesDoc,
  writeDelegated,
} from "../docDelegate.js";

const ASK = "독서 캠프 결과 보고서 써 줘. 참가 29명, 도서 298,000원.";
const turn = (message = ASK, { input = {}, ctx = {} } = {}) => ({
  input: { message, history: [], ...input },
  ctx: { deps: { templates: async () => [] }, user: { _id: "u" }, ...ctx },
});
const says = (one, needs_lookup) => async () => ({
  text: JSON.stringify({ documents: ["보고서"], activity: "", other: !one, needs_lookup }),
  usage: { promptTokens: 1 },
});

test.each([
  [ASK, "report"],
  ["2학년 진로 체험 가정통신문 써 줘. 4월 16일 금요일.", "parent-letter"],
  ["중1 사회 등고선 45분 수업안 짜 줘", "lesson-plan"],
  ["회의록 써 줘", "minutes"],
  ["중2 수학 연립방정식 쪽지시험 4문항. 16점 만점이고 10분. 정답은 뒤에.", "exam"],
  ["중3 영어 말하기 루브릭 짜 줘. 15점 만점", "rubric"],
  ["이 활동 루브릭 만들어 줘. 15점 만점", ""],
  ["지난번 회의록", ""],
  ["학부모 총회 회의록은 어디에서 볼 수 있어?", ""],
  ["청소년수련관에 보낼 협조 공문 써 줘. 2027년 2월 4일 목요일 오후 2시.", "official-letter"],
  ["가온이 어머니께 보낼 글로 써 줘. 2교시쯤 엎드림. 발표는 전보다 잘함.", "any"],
])("%s → 맡길 수 있는 종류", (message, kind) => {
  expect(delegableKind(turn(message))).toBe(kind);
});

test("활동 화면에서 루브릭을 짜 달라면 문서가 아니라 그 활동의 일이다", () => {
  expect(delegableKind(turn("루브릭 짜 줘. 15점 만점", { ctx: { pageContext: { pageType: "activity" } } }))).toBe("");
});

test("활동만 만들라는 말은 문서 스킬이 맡지 않는다. 문서도 함께인지는 판단하는 호출이 본다", async () => {
  expect(delegableKind(turn("일차함수 퀴즈 활동 만들어 줘"))).toBe("any");
  expect((await delegatesDoc({ prepared: turn("일차함수 퀴즈 활동 만들어 줘"), complete: async () => ({ text: JSON.stringify({ documents: [], activity: "일차함수 퀴즈", other: false, needs_lookup: false }) }) })).yes).toBe(false);
});

test.each([
  ["낼 양식을 확인하지 못한 품의", turn("과학실 물품 구입 품의서 써 줘")],
  ["신청", turn("현장체험학습 신청서 써 줘. 4월 16일 금요일")],
  ["영어로 쓸 글", turn("가정통신문을 영어로 써 줘. 4월 16일 휴업")],
  ["템플릿을 말함", turn("보고서 템플릿으로 써 줘")],
  ["묻는 말", turn("결과 보고서에는 뭐가 들어가?")],
  ["첨부가 있음", turn(ASK, { input: { attachments: [{ name: "a.pdf" }] } })],
  [
    "문서 편집 화면",
    turn(ASK, { ctx: { pageContext: { pageType: "document" } } }),
  ],
])("%s은 모델에 묻지도 않고 에이전트가 한다", async (_name, prepared) => {
  let calls = 0;
  const out = await delegatesDoc({
    prepared,
    complete: async () => {
      calls += 1;
      return { text: "{}" };
    },
  });
  expect(out.yes).toBe(false);
  expect(calls).toBe(0);
});

test("판단이 새 문서 하나이고 찾아볼 것이 없을 때만 맡긴다. 못 읽은 답·오류는 에이전트가 한다", async () => {
  const ask = (complete) =>
    delegatesDoc({
      prepared: turn(ASK, { ctx: { user: null } }),
      complete,
    }).then((out) => out.yes);
  const templates = jest.spyOn(
    await import("../../../tools/lib/docTemplate.js"),
    "hasSchoolTemplate",
  );
  templates.mockResolvedValue(false);
  expect(await ask(says(true, false))).toBe(true);
  expect(await ask(says(true, true))).toBe(false);
  expect(await ask(says(false, false))).toBe(false);
  expect(await ask(async () => ({ text: "잘 모르겠습니다" }))).toBe(false);
  expect(
    await ask(async () => {
      throw new Error("down");
    }),
  ).toBe(false);
  templates.mockResolvedValue(true); // 학교 템플릿이 있으면 그 꼴이 먼저다
  expect(await ask(says(true, false))).toBe(false);
  templates.mockRestore();
});

test("앞 대화를 자료로 넘기고, 비운 칸을 답에 알린다", async () => {
  const seen = [];
  const history = [
    { role: "user", content: "캠프 장소는 도서관이야." },
    { role: "assistant", content: "네, 도서관으로 정리했습니다." },
  ];
  const dispatch = async (args) => {
    seen.push(args);
    return {
      text: "만들었습니다.",
      draft: {
        kind: "document",
        title: "보고",
        content: "| 항목 | 내용 |\n| --- | --- |\n| 담당 | (선생님이 채움) |",
      },
    };
  };
  const out = await writeDelegated({
    prepared: turn(ASK, { input: { history } }),
    skillGate: {},
    dispatch,
  });
  expect(seen[0]).toMatchObject({ skillId: "document-draft", request: ASK });
  expect(seen[0].ctx.pageContext.sourceText).toContain("도서관");
  expect(out.text).toContain("담당");
  expect(out.draft.title).toBe("보고");
});

test("회의록에서 「나」가 누구인지 알려 준다. 다른 글에는 이름을 싣지 않는다", async () => {
  const sourceFor = async (message) => {
    let source = "";
    const dispatch = async (input) => {
      source = input.ctx.pageContext?.sourceText || "";
      return { text: "썼습니다.", draft: { kind: "document", title: "글", content: "본문" } };
    };
    await writeDelegated({ prepared: turn(message, { ctx: { user: { _id: "u", userName: "강민서" } } }), skillGate: {}, dispatch });
    return source;
  };
  expect(await sourceFor("협의회 회의록 써 줘. 참석은 나랑 오세영.")).toContain("강민서");
  expect(await sourceFor("협의회 회의록 써 줘. 참석은 나랑 오세영.")).not.toContain("[부탁한 교사]"); // 이름표가 참석 칸에 그대로 들어갔다(#3223 157·161·162묶음)
  expect(await sourceFor("학부모 총회 안내문 써 줘.")).not.toContain("강민서");
});

test("초안이 없거나 스킬이 실패하면 null", async () => {
  const prepared = turn();
  expect(
    await writeDelegated({
      prepared,
      skillGate: {},
      dispatch: async () => ({ text: "물음", draft: null }),
    }),
  ).toBeNull();
  expect(
    await writeDelegated({
      prepared,
      skillGate: {},
      dispatch: async () => {
        throw new Error("x");
      },
    }),
  ).toBeNull();
});

describe("기안·품의", () => {
  const MEMO = "진로 특강 외부 강사 초빙 계획 기안 써 줘. 1월 26일 화요일 13:30, 2학년 62명, 시청각실.";
  const school = () => ({
    academyId: "a",
    school: { _id: "s" },
    deps: { templates: async () => [], writingRules: async () => ({ title: "작성법", text: "날짜는 온점으로 쓴다." }) },
  });
  const formal = { form: { _id: "f", title: "진로 특강 기안", fields: [] }, board: { _id: "b", name: "결재" }, check: { allowed: true } };

  test("종류를 안다", () => {
    expect(delegableKind(turn(MEMO))).toBe("approval");
    expect(delegableKind(turn("현장체험학습 실시 계획 내부결재 기안문 써 줘. 1월 21일 목요일"))).toBe("approval");
    expect(delegableKind(turn("학부모 연수 운영 품의서 써 줘. 1월 20일 수요일"))).toBe("proposal");
    expect(delegableKind(turn("평가 시기 안내문 써 줘"))).not.toBe("approval");
  });

  test("낼 양식이 없을 때만 맡긴다", async () => {
    const pairs = jest.spyOn(await import("../../../tools/lib/filingForms.js"), "loadFilingPairs");
    const ask = async (forms) => {
      pairs.mockResolvedValue(forms);
      return delegatesDoc({ prepared: turn(MEMO, { ctx: school() }), complete: says(true, false) });
    };
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    const adminForms = jest.spyOn(await import("../../../tools/lib/adminForms.js"), "adminFormNoResponses").mockResolvedValue(null);
    const elsewhere = jest.spyOn(await import("../../../tools/lib/adminForms.js"), "adminFormElsewhere").mockResolvedValue(null);
    expect(await ask([])).toMatchObject({ yes: true });
    expect(await ask([formal])).toMatchObject({ yes: false, miss: "doc:form" });
    pairs.mockRejectedValue(new Error("down")); // 확인하지 못했으면 에이전트가 찾는다
    expect((await delegatesDoc({ prepared: turn(MEMO, { ctx: school() }), complete: says(true, false) })).yes).toBe(false);
    [pairs, templates, adminForms, elsewhere].forEach((one) => one.mockRestore());
  });

  test("기안의 꼴과 학교 작성 규칙을 함께 보내고, 양식이 없다고 알린다", async () => {
    const seen = [];
    const dispatch = async (args) => {
      seen.push(args.ctx.pageContext.sourceText);
      return { text: "만들었습니다.", draft: { kind: "document", title: "기안", content: "본문" } };
    };
    const out = await writeDelegated({ prepared: turn(MEMO, { ctx: school() }), skillGate: {}, dispatch });
    expect(seen[0]).toContain("[기안·공문의 꼴]");
    expect(seen[0]).toContain("날짜는 온점으로 쓴다.");
    expect(out.text).toContain("결재 양식이 보드에 없어");
    const letter = await writeDelegated({ prepared: turn("도서관에 보낼 협조 공문 써 줘", { ctx: school() }), skillGate: {}, dispatch });
    expect(seen[1]).toContain("날짜는 온점으로 쓴다.");
    expect(letter.text).not.toContain("결재 양식");
  });
});

describe("붙여 준 글로 하는 일", () => {
  const NOTICE = '\n"본교는 1월 15일(금) 15시 30분부터 17시까지 시청각실에서 신입생 예비소집을 실시하오니 보호자께서는 취학통지서를 지참하시어 참석하여 주시기 바랍니다. 불참 시 1월 13일까지 연락 바랍니다."';
  const PLAN = "\n중1 과학 부피와 질량\n도입 5분: 나무와 쇠 들어 보기\n설명 15분: 부피와 질량의 뜻, 단위, 눈금실린더 읽는 법\n모둠 활동 15분: 돌멩이 세 개 재서 표에 적기\n정리 10분";

  test.each([
    ["합치기", `두 부서가 낸 안내를 한 장으로 합쳐 줘.${NOTICE}`],
    ["쉬운 말과 영어", `이 안내를 쉬운 한국어로 바꾸고, 영어로도 써 줘.${NOTICE}`],
    ["작년 계획서를 새 판으로", `작년 계획서야. 올해 것으로 고쳐 줘. 시간은 10시~16시.${PLAN}`],
    ["활동이라는 말이 든 수업안 줄이기", `45분 수업을 30분으로 줄여야 해. 모둠 활동은 살려 줘.${PLAN}`],
  ])("%s", (_name, message) => {
    expect(delegableKind(turn(message))).toBe("given");
  });

  test("붙인 글이 짧거나 없으면 전과 같다", () => {
    expect(delegableKind(turn("두 부서가 낸 안내를 한 장으로 합쳐 줘."))).toBe("");
    expect(delegableKind(turn("이 안내를 영어로 써 줘.\n1월 15일 예비소집"))).toBe("");
  });

  test("판단은 붙여 준 글을 두고 묻고, 쓸 때 바탕을 지키는 법을 싣는다", async () => {
    const prepared = turn(`이 안내를 합쳐 줘.${NOTICE}`);
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    let asked = "";
    const out = await delegatesDoc({
      prepared,
      complete: async ({ system }) => {
        asked = system;
        return { text: JSON.stringify({ only_new_document: true, needs_lookup: false }), usage: null };
      },
    });
    expect(out.yes).toBe(true);
    expect(asked).toContain("붙여 준 글");
    let source = "";
    await writeDelegated({
      prepared,
      skillGate: {},
      dispatch: async ({ ctx }) => {
        source = ctx.pageContext.sourceText;
        return { text: "만들었습니다.", draft: { kind: "document", title: "안내", content: "본문" } };
      },
    });
    expect(source).toContain("[붙여 준 글로 쓰는 법]");
    templates.mockRestore();
  });
});

describe("문서를 여러 편 부탁한 말", () => {
  const TWO = "봄 산책 문서를 따로 두 개 만들어 줘. 학부모 안내문(4월 9일 금요일 10시 출발)과 교사용 역할표(인솔 가온, 구급 나린).";
  const lists = (documents, other = false, more = {}) => async () => ({ text: JSON.stringify({ documents, activity: "", other, needs_lookup: false, ...more }), usage: null });
  const ask = async (documents, other, more) => {
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    const out = await delegatesDoc({ prepared: turn(TWO), complete: lists(documents, other, more) });
    templates.mockRestore();
    return out;
  };

  test("두세 편이면 이름과 함께, 한 편이면 그대로 맡기고, 네 편·결재 글·다른 일이 섞이면 에이전트가 한다", async () => {
    expect(await ask(["학부모 안내문", "교사용 역할표"])).toMatchObject({ yes: true, parts: ["학부모 안내문", "교사용 역할표"] });
    expect(await ask(["학부모 안내문"])).toEqual({ yes: true, usage: null });
    expect(await ask(["학부모 안내문", "교사용 역할표"], true)).toMatchObject({ yes: false, miss: "doc:judge-other" });
    expect((await ask(["가", "나", "다", "라"])).yes).toBe(false);
    expect(await ask([], false, { activity: "인권과 헌법 퀴즈" })).toMatchObject({ yes: false, miss: "doc:judge-activity" });
    const app = (documents) => ask(documents, false, { web_app: true });
    expect(await app([])).toMatchObject({ yes: false, miss: "doc:judge-app" });
    expect(await app(["학부모 안내문"])).toMatchObject({ yes: false, miss: "doc:judge-other" });
    expect(await ask(["학부모 안내문", "운영 품의서"])).toMatchObject({ yes: false, miss: "doc:form" });
  });

  const PARTS = ["학부모 안내문", "교사용 역할표"];
  test("「문자용 요약」이 섞여도 여러 편이면 맡기고, 짧은 글 한 편이면 두고 본다", async () => {
    const pack = "학부모께 나갈 것 세 가지를 만들어 줘: 가정통신문, 회신서, 문자용 80자 요약. 내용: 1월 15일 금요일 겨울 생태 체험. 장소 푸른숲 생태원. 08:40 학교 정문 집합, 16:30 도착.";
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    const go = (documents) => delegatesDoc({ prepared: turn(pack), complete: lists(documents, false) });
    expect((await go(["가정통신문", "회신서", "문자용 요약"])).parts).toHaveLength(3);
    expect(await go(["가정통신문"])).toMatchObject({ yes: false, miss: "doc:brief" });
    templates.mockRestore();
  });

  test("편마다 따로 쓰고 한 답에 묶는다", async () => {
    const seen = [];
    const out = await writeDelegated({
      prepared: turn(TWO),
      skillGate: {},
      parts: PARTS,
      dispatch: async ({ request, ctx }) => {
        seen.push({ request, source: ctx.pageContext.sourceText });
        return { text: `${request} 끝`, draft: { kind: "document", title: request, content: `${request} 본문` }, usage: { promptTokens: 1 } };
      },
    });
    expect(seen.map((one) => one.request)).toEqual(["학부모 안내문 써 줘.", "교사용 역할표 써 줘."]);
    expect(seen.every((one) => one.source.includes("4월 9일") && one.source.includes("한 편만"))).toBe(true);
    expect(out.draft.title).toContain("역할표");
    expect(out.draft.earlier.map((one) => one.title)).toEqual(["학부모 안내문 써 줘."]);
    expect(out.text).toContain("안내문");
  });

  test("번호를 매겨 길게 적은 부탁은 붙여 준 글로 보여도, 새로 쓸 글이 있는지 다시 묻는다", async () => {
    const listed = "학부모 독서 모임을 내가 맡았어. 세 가지 부탁해.\n1) 학부모 단톡방 안내. 3월 18일 목요일 19시 북카페\n2) 책갈피에 넣을 환영 문구 두 줄\n3) 5분쯤 되는 여는 말 대본. 인사, 책 고른 까닭, 모임 약속 순서\n참가비 136,000원에서 59,500원 쓰면 얼마 남아?";
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    const asked = [];
    const names = ["단톡방 안내", "환영 문구", "여는 말 대본"];
    const complete = async ({ system }) => {
      asked.push(system);
      return { text: JSON.stringify(system.includes("only_new_document") ? { only_new_document: false, needs_lookup: false } : { documents: names, activity: "", other: false, needs_lookup: false }), usage: { totalTokens: 1 } };
    };
    expect(await delegatesDoc({ prepared: turn(listed), complete })).toMatchObject({ yes: true, parts: names });
    expect(asked.length).toBeLessThanOrEqual(2);
    templates.mockRestore();
  });

  test("글과 함께 물은 셈은 글보다 먼저 답한다", async () => {
    const dispatch = async ({ request }) => ({ text: request, draft: { kind: "document", title: request, content: `${request} 본문` } });
    const complete = async ({ messages }) => ({ text: messages[0].content.includes("<교사의 말>") ? "76,500원이 남습니다." : "<<<PASS>>>", usage: null });
    const out = await writeDelegated({ prepared: turn(TWO), skillGate: {}, parts: PARTS, dispatch, complete });
    expect(out.text.startsWith("76,500원이 남습니다.")).toBe(true);
  });

  test("함께 물은 것에 답하는 호출은 쓰고 있는 글의 이름을 받는다", async () => {
    const heard = [];
    const dispatch = async ({ request }) => ({ text: request, draft: { kind: "document", title: request, content: `${request} 본문` } });
    const complete = async ({ messages }) => (heard.push(messages[0].content), { text: "<<<NONE>>>", usage: null });
    const out = await writeDelegated({ prepared: turn(TWO), skillGate: {}, parts: PARTS, dispatch, complete });
    const aside = heard.find((one) => one.includes("<교사의 말>"));
    PARTS.forEach((name) => expect(aside.split("이미 쓰고 있는 글")[1]).toContain(name));
    expect(out.text).not.toContain("NONE");
  });

  test("한 편이라도 못 쓰면 에이전트가 모두 한다", async () => {
    const dispatch = async ({ request }) => (request.includes("역할표") ? { text: "물음", draft: null } : { text: "됨", draft: { kind: "document", title: "안내", content: "본문" } });
    expect(await writeDelegated({ prepared: turn(TWO), skillGate: {}, parts: PARTS, dispatch })).toBeNull();
  });
});

test("글의 이름을 활동으로도 적은 판단은 글 한 편으로 읽는다(#3223 149묶음)", async () => {
  jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
  const judge = (message, documents, activity) => delegatesDoc({ prepared: turn(message), complete: async () => ({ text: JSON.stringify({ documents, activity, other: false, needs_lookup: false }) }) });
  const one = await judge("공지 하나 써 줘.", ["공지"], "공지");
  expect(one).toMatchObject({ yes: true });
  expect(one.activity).toBeUndefined();
  expect((await judge("공지 하나 써 줘.", [], "공지")).yes).toBe(true);
  expect((await judge("공지 쓰고 참가 신청도 만들어 줘.", ["공지"], "참가 신청")).activity).toBe("참가 신청");
});

test("찾아볼 것이 있다고 해도 쓸 글의 이름만 댔거나 말에 없는 것이면 바로 쓴다(#3223 149묶음)", async () => {
  jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
  const judge = async (message, lookup_words) => (await delegatesDoc({ prepared: turn(message), complete: async () => ({ text: JSON.stringify({ documents: ["방송반 인수인계서"], activity: "", other: false, needs_lookup: true, lookup_words }) }) })).yes;
  expect(await judge("방송반 인수인계서 초안 써 줘.", "방송반 인수인계서")).toBe(true);
  expect(await judge("방송반 인수인계서 초안 써 줘.", "방송반 활동 기록")).toBe(true);
  expect(await judge("방송반 인수인계서 하나 써 줘.", "방송반 인수인계서 하나")).toBe(true);
  expect(await judge("방송반 인수인계서 초안 써 줘.", "")).toBe(true);
  expect(await judge("작년 인수인계서 보고 방송반 인수인계서 써 줘.", "작년 인수인계서")).toBe(false);
  expect(await judge("방송반 인수인계서 초안 써 줘.", undefined)).toBe(false);
});

test("글의 종류만 말한 짧은 부탁은 되묻지 않고 채워 쓸 꼴을 쓰게 한다(#3223 149묶음)", async () => {
  const seen = [];
  const dispatch = async (req) => { seen.push(req.ctx.pageContext); return { text: "썼습니다.", draft: { kind: "document", title: "공지", content: "# 공지\n\n- 일시: (선생님이 채움)" }, usage: null }; };
  await writeDelegated({ prepared: turn("공지 하나 써 줘."), dispatch });
  await writeDelegated({ prepared: turn("1월 7일 목요일은 급식실 배관 공사라 급식이 없고 전교생이 도시락을 가져와야 한다는 공지 하나 써 줘."), dispatch });
  expect(seen[0].askAnswered).toBe(true);
  expect(seen[0].sourceText).toContain("지어내지 않습니다");
  expect(seen[1]?.askAnswered).toBeUndefined();
});

test("앞 글이 있는 대화의 짧은 부탁은 빈칸을 내지 않고 앞 글의 내용을 알리게 한다(#2847 156묶음)", async () => {
  const seen = [];
  const dispatch = async (req) => { seen.push(req.ctx.pageContext.sourceText); return { text: "썼습니다.", draft: { kind: "document", title: "안내", content: "# 안내\n\n강당에서 합니다." }, usage: null }; };
  const history = [{ role: "user", content: "회의록 써 줘" }, { role: "assistant", content: "썼습니다.\n[작성한 문서「협의회 회의록」]\n# 협의회 회의록\n졸업식은 1월 15일 금요일 10시 강당" }];
  await writeDelegated({ prepared: turn("카톡 안내문 써 줘.", { input: { history } }), dispatch });
  expect(seen[0]).toContain("앞 글에 이은 짧은 부탁");
  expect(seen[0]).not.toContain("내용을 말하지 않은 부탁");
  expect(seen[0]).toContain("1월 15일 금요일 10시 강당");
});

test("칸과 글자 수를 말로 준 공모 신청서는 학교 양식이 아니라 새로 쓸 글이다(2027-01-01)", () => {
  const ask = (message) => delegableKind({ ctx: {}, input: { message, history: [] } });
  expect(ask("구청 텃밭 공모 신청서 좀 써 줘. 칸이 둘이야: 신청 사유(공백 포함 500자 이내), 예산표. 상자텃밭 8개 45,000원씩")).toBeTruthy();
  expect(ask("체험학습 신청서 써 줘. 가족 여행이고 1월 8일이야")).toBe("");
  expect(ask("체험학습 신청서 써 줘. 사유 300자 이내로")).toBe("");
});
