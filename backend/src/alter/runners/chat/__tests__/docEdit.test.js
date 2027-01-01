/** 앞 문서를 고치는 말은 짧은 호출로 바꿀 곳만 받고, 확인은 문서 도구의 것을 그대로 쓴다. */
import { checkedDoc, editPriorDoc, readReply } from "../docEdit.js";
import { editableDoc, workOnPriorDoc } from "../docDelegate.js";

const DOC = {
  title: "봄 산책 안내",
  content: "# 봄 산책 안내\n\n- 도착: 12시 30분\n- 준비물: 물, 모자\n\n| 항목 | 금액 |\n| --- | --- |\n| 버스 | 200,000원 |\n| 간식 | 50,000원 |\n| 합계 | 250,000원 |",
};
const history = [
  { role: "user", content: "봄 산책 안내문 써 줘" },
  { role: "assistant", content: `만들었습니다.\n[작성한 문서「${DOC.title}」]\n${DOC.content}` },
];
const turn = (message, { input = {}, ctx = {} } = {}) => ({ input: { message, history, ...input }, ctx: { user: { _id: "u" }, now: "2026-12-30T01:00:00Z", ...ctx } });
const plays = (...texts) => {
  const seen = [];
  const complete = async (req) => {
    seen.push(req);
    return { text: texts[seen.length - 1] ?? "<<<PASS>>>", usage: { promptTokens: 1, totalTokens: 1 } };
  };
  return { seen, complete };
};
const edit = (pairs, answer = "바꿨습니다.") => `<<<EDIT>>>\n<<<PLAN>>>\n바꿀 곳\n${pairs.map(([a, b]) => `<<<FIND>>>\n${a}\n<<<TO>>>\n${b}`).join("\n")}\n<<<ANSWER>>>\n${answer}\n<<<END>>>`;

test("표지마다 갈라 읽는다. 빼는 자리의 빈 글도 읽는다", () => {
  expect(readReply(edit([["모자", "모자, 돗자리"], ["물, ", ""]]))).toMatchObject({ act: "edit", edits: [{ find: "모자", replace: "모자, 돗자리" }, { find: "물,", replace: "" }], answer: "바꿨습니다." });
  expect(readReply("<<<NEW>>>").act).toBe("new");
  expect(readReply("<<<NEW>>>\n- 활동지\n2. 「형성평가」\n").names).toEqual(["활동지", "형성평가"]);
  expect(readReply("<<<PASS>>>").act).toBe("pass");
  expect(readReply("잘 모르겠습니다").act).toBe("pass");
  expect(readReply("<<<EDIT>>>\n<<<ANSWER>>>\n바꿨어요").act).toBe("pass"); // 바꾼 것 없이 바꿨다고 한 답
});

test("빼라는 것이 문서에 없으면 에이전트로 넘기지 않고 없다는 답을 낸다", async () => {
  const said = "문서에 돗자리 줄은 없습니다. 합계 250,000원은 맞습니다.";
  const { complete, seen } = plays(`<<<NONE>>>\n${said}\n<<<END>>>`);
  const out = await editPriorDoc({ prepared: turn("돗자리 줄을 빼고 합계가 맞는지 봐 줘"), doc: DOC, complete });
  expect(out).toMatchObject({ act: "none", told: true, text: said, usage: { totalTokens: 1 } });
  expect(out.draft).toBeUndefined();
  expect(seen).toHaveLength(1);
  expect(readReply("<<<NONE>>>").act).toBe("pass"); // 할 말이 없으면 답이 아니다
});

test("바꾼 곳만 달라지고 나머지는 글자 그대로다", async () => {
  const { complete, seen } = plays(edit([["- 도착: 12시 30분", "- 도착: 12시 50분"], ["물, 모자", "물, 모자, 돗자리"]]));
  const out = await editPriorDoc({ prepared: turn("돗자리도 넣고 도착은 12시 50분으로 바꿔 줘"), doc: DOC, complete });
  expect(out.act).toBe("edit");
  expect(out.draft.title).toBe(DOC.title);
  expect(out.draft.writeMode).toBe("refine");
  expect(out.draft.content).toContain("12시 50분");
  expect(out.draft.content).toContain("돗자리");
  expect(out.draft.content).toContain("| 합계 | 250,000원 |");
  expect(seen[0].messages[0].content).toContain("오늘: 2026-12-30 (수)");
});

test("합계가 어긋나면 까닭을 주고 다시 받아 맞춘다", async () => {
  const { complete, seen } = plays(edit([["| 간식 | 50,000원 |", "| 간식 | 80,000원 |"]]), edit([["| 합계 | 250,000원 |", "| 합계 | 280,000원 |"]], "간식을 80,000원으로, 합계를 280,000원으로 바꿨습니다."));
  const out = await editPriorDoc({ prepared: turn("간식을 80,000원으로 바꿔 줘"), doc: DOC, complete });
  expect(seen).toHaveLength(2);
  expect(seen[1].messages.at(-1).content).toContain("합계");
  expect(out.draft.content).toContain("| 간식 | 80,000원 |");
  expect(out.draft.content).toContain("| 합계 | 280,000원 |");
  expect(out.usage.totalTokens).toBe(2);
});

test("전체를 다시 쓴 글이 확인에 걸려도, 이대로가 맞다고 하면 그 글을 낸다", async () => {
  const whole = `<<<EDIT>>>\n<<<PLAN>>>\n표로\n<<<WHOLE>>>\n# 봄 산책 안내\n\n| 항목 | 내용 |\n| --- | --- |\n| 도착 | 12시 30분 |\n| 준비물 | 물, 모자 |\n\n| 항목 | 금액 |\n| --- | --- |\n| 버스 | 200,000원 |\n| 간식 | 50,000원 |\n| 합계 | 260,000원 |\n<<<ANSWER>>>\n표로 정리했습니다.\n<<<END>>>`;
  const { complete, seen } = plays(whole, "<<<PASS>>>");
  const out = await editPriorDoc({ prepared: turn("전체를 표로 바꿔 줘"), doc: DOC, complete });
  expect(seen[1].messages.at(-1).content).toContain("| 도착 | 12시 30분 |");
  expect(out.act).toBe("edit");
  expect(out.draft.content).toContain("| 도착 | 12시 30분 |");
  expect(out.text).toBe("표로 정리했습니다.");
});

test("찾지 못한 곳이 있는데 이대로 두라면 덜 고친 글을 내지 않고 에이전트가 한다", async () => {
  const { complete } = plays(edit([["12시 30분", "12시 50분"], ["없는 줄", "새 줄"]]), "<<<PASS>>>");
  expect(await editPriorDoc({ prepared: turn("도착을 12시 50분으로 바꾸고 준비물도 바꿔 줘"), doc: DOC, complete })).toMatchObject({ act: "pass", why: "no-draft" });
});

test("들여 쓴 줄 뒤에 더한 줄도 같은 만큼 들여 쓴다", async () => {
  const doc = { title: "연수 계획", content: "1. 내용\n  가. 장소: 시청각실\n  나. 대상: 학부모" };
  const { complete } = plays(edit([["나. 대상: 학부모", "나. 대상: 학부모\n다. 연수 뒤 만족도 조사를 한다."]]));
  const out = await editPriorDoc({ prepared: turn("만족도 조사도 넣어 줘"), doc, complete });
  expect(out.draft.content).toContain("\n  다. 연수 뒤");
});

test("넘기라는 답이면 쓴 양만 돌려주고 에이전트가 한다", async () => {
  const { complete } = plays("<<<PASS>>>");
  expect(await editPriorDoc({ prepared: turn("이걸 공지 보드에 올려 줘"), doc: DOC, complete })).toMatchObject({ act: "pass", usage: { totalTokens: 1 } });
});

test("앞 내용으로 다른 문서를 쓰라는 말은 문서 스킬이 쓴다", async () => {
  const { complete } = plays("<<<NEW>>>");
  const asked = [];
  const dispatch = async (args) => {
    asked.push(args.skillId);
    return { text: "만들었습니다.", draft: { kind: "document", title: "역할표", content: "# 역할표\n\n- 인솔: 김하나" }, usage: { totalTokens: 5 } };
  };
  const out = await workOnPriorDoc({ prepared: turn("이걸로 교사용 역할표 만들어 줘"), doc: DOC, complete, skillGate: {}, dispatch });
  expect(asked).toEqual(["document-draft"]);
  expect(out.draft.title).toBe("역할표");
  expect(out.usage.totalTokens).toBe(6);
});

test("스킬이 새로 쓴 글도 셈을 확인하고 틀린 줄만 고친다", async () => {
  const { complete, seen } = plays(edit([["| 합계 | 260,000원 |", "| 합계 | 250,000원 |"]]));
  const draft = { kind: "document", title: "정산서", content: DOC.content.replace("합계 | 250,000", "합계 | 260,000") };
  const prepared = { ...turn("산책 정산서 써 줘"), input: { message: "산책 정산서 써 줘", history: [] } };
  const out = await checkedDoc({ prepared, draft, complete });
  expect(seen).toHaveLength(1);
  expect(out.draft.content).toContain("| 합계 | 250,000원 |");
  const right = await checkedDoc({ prepared, draft: { ...draft, content: DOC.content }, complete });
  expect(right.usage).toBeNull();
});

test.each([
  ["고치는 말", turn("도착을 12시 50분으로 바꿔 줘"), true],
  ["묻는 말", turn("도착이 몇 시야?"), false],
  ["고치라는 동사 없이 문서를 두고 한 말", turn("너무 딱딱해. 좀 더 부드럽게, 짧게."), true],
  ["다른 일을 묻는 말", turn("내일 뭐 있어"), false],
  ["보드에 올리는 말", turn("이 내용으로 공지 보드에 글 올려 줘"), false],
  ["첨부가 있음", turn("이 파일대로 고쳐 줘", { input: { attachments: [{ name: "a" }] } }), false],
  ["붙이라는 말", turn("준비물 뒤에 비상 연락처 칸을 붙여 줘"), true],
  ["한 답에 문서가 둘이면 함께 고친다", turn("돗자리도 넣어 줘", { input: { history: [...history.slice(0, 1), { role: "assistant", content: `${history[1].content}\n[작성한 문서「역할표」]\n# 역할표` }] } }), true],
  ["앞 문서가 없음", turn("도착을 바꿔 줘", { input: { history: [] } }), false],
  ["문서 편집 화면", turn("도착을 바꿔 줘", { ctx: { pageContext: { pageType: "document" } } }), false],
])("%s", (_name, prepared, yes) => {
  expect(Boolean(editableDoc(prepared))).toBe(yes);
});

describe("한 답에 만든 문서 둘을 두고 한 말", () => {
  const TABLE = "# 역할표\n\n- 도착: 12시 30분\n- 인솔: 가온";
  const both = turn("돗자리도 가져오라고 해 줘. 도착은 12시 50분으로 바꾸고.", { input: { history: [history[0], { role: "assistant", content: `${history[1].content}\n\n[작성한 문서「역할표」]\n${TABLE}` }] } });
  const NOTICE = edit([["- 도착: 12시 30분", "- 도착: 12시 50분"], ["물, 모자", "물, 모자, 돗자리"]], "돗자리를 더하고 도착을 12시 50분으로 바꿨습니다.");
  const go = (notice, table, aside = "<<<NONE>>>") => {
    const seen = [];
    const complete = async (req) => {
      const first = req.messages[0].content;
      if (first.includes("<교사의 말>")) return { text: aside, usage: { totalTokens: 1 } }; // 글과 함께 물은 것(sideAnswer.js)
      seen.push(first);
      return { text: first.includes("다른 문서: 「역할표」") ? notice : table, usage: { totalTokens: 1 } };
    };
    return { seen, out: () => workOnPriorDoc({ prepared: both, doc: editableDoc(both), complete }) };
  };

  test("문서마다 제 몫을 고쳐 한 답에 묶는다", async () => {
    const { seen, out } = go(NOTICE, edit([["- 도착: 12시 30분", "- 도착: 12시 50분"]], "도착을 12시 50분으로 바꿨습니다."));
    const made = await out();
    expect(seen).toHaveLength(2);
    const docs = [made.draft, ...made.draft.earlier];
    expect(docs.map((one) => one.title).sort()).toEqual(["봄 산책 안내", "역할표"].sort());
    expect(docs.every((one) => one.content.includes("12시 50분"))).toBe(true);
    expect(docs.find((one) => one.title === "역할표").content).not.toContain("돗자리");
    expect(made.text).toContain("**역할표**");
    expect(made.text).not.toContain("NONE");
  });

  test("한 문서에서 바뀐 옛 값이 남은 문서가 넘기면 그 값을 알려 한 번 더 묻는다", async () => {
    const { seen, out } = go(NOTICE, "<<<PASS>>>");
    expect((await out()).draft.title).toBe("봄 산책 안내");
    expect(seen).toHaveLength(3);
    expect(seen[2]).toContain("「12시 30분」");
    expect(seen[2]).not.toContain("「250,000원」"); // 역할표에 없는 값은 말하지 않는다
  });

  test("고치면서 새 글도 부탁했으면 고친 글들과 함께 문서 스킬이 쓴 새 글을 낸다", async () => {
    const asked = [];
    const dispatch = async (req) => { asked.push(req.request); return { text: "문자를 썼습니다.", draft: { kind: "document", title: "변경 안내 문자", content: "도착이 12시 50분으로 바뀌었습니다." }, usage: null }; };
    const table = edit([["- 도착: 12시 30분", "- 도착: 12시 50분"]]);
    const complete = async (req) => {
      const first = req.messages[0].content;
      const text = first.includes("<교사의 말>") ? "<<<NEW>>> 변경 안내 문자" : first.includes("다른 문서: 「역할표」") ? NOTICE : table;
      return { text, usage: { totalTokens: 1 } };
    };
    const made = await workOnPriorDoc({ prepared: both, doc: editableDoc(both), complete, dispatch });
    expect(asked).toEqual(["변경 안내 문자 써 줘."]);
    expect(made.draft.title).toBe("변경 안내 문자");
    expect(made.draft.earlier).toHaveLength(2);
    expect(made.text).toContain("**역할표**");
    expect(made.text).not.toContain("NEW");
  });

  test("앞 초안에 Alter가 쓴 「오늘」에는 고치는 날짜를 붙이지 않고, 겹친 맺음말은 하나만 남긴다", async () => {
    const CLOSE = "많은 참여 부탁드립니다. 감사합니다.";
    const talk = [history[0], { role: "assistant", content: `만들었습니다.\n\n[작성한 문서「모임 안내」]\n# 모임 안내\n\n- 시작: 19시\n\n오늘이 첫 모임입니다.\n\n${CLOSE}` }];
    const one = turn("시작을 18시 30분으로 바꿔 줘", { input: { history: talk } });
    const out = await workOnPriorDoc({ prepared: one, doc: editableDoc(one), complete: async () => ({ text: edit([["- 시작: 19시", "- 시작: 18시 30분"], [CLOSE, `${CLOSE}\n\n${CLOSE}`]], "18시 30분으로 바꿨습니다."), usage: null }) });
    expect(out.draft.content).toContain("오늘이 첫 모임입니다.");
    expect(out.draft.content.split(CLOSE)).toHaveLength(2);
  });

  test("고치면서 함께 물은 셈은 고친 곳보다 먼저 답한다", async () => {
    const made = await go(NOTICE, "<<<PASS>>>", "한 사람당 5,000원이고 11,000원이 남습니다.").out();
    expect(made.text.indexOf("5,000원")).toBeLessThan(made.text.indexOf("**봄 산책 안내**"));
    expect(made.draft.content).not.toContain("5,000원");
  });

  test("바꿀 것이 없는 문서는 두고, 하나라도 실패하거나 모두 넘기면 에이전트가 한다", async () => {
    const one = await go(NOTICE, "<<<PASS>>>").out();
    expect(one.draft.title).toBe("봄 산책 안내");
    expect(one.draft.earlier).toBeUndefined();
    expect((await go(NOTICE, "<<<NEW>>>").out()).draft).toBeUndefined();
    expect((await go("<<<PASS>>>", "<<<PASS>>>").out()).draft).toBeUndefined();
  });
});

describe("제목에 든 시간을 바꾸는 고치기(#3223 144·145묶음)", () => {
  const LESSON = {
    title: "기체의 성질 탐구 (50분)",
    content: "# 기체의 성질 탐구 (50분)\n\n중1 과학 · 50분\n\n준비물은 주사기와 풍선입니다. 모둠마다 주사기를 눌러 보고 부피가 어떻게 달라지는지 적습니다.\n\n| 준비물 | 금액 |\n| --- | --- |\n| 주사기 | 20,000원 |\n| 풍선 | 5,000원 |\n| 합계 | 25,000원 |",
  };
  const NAME = [["# 기체의 성질 탐구 (50분)", "# 기체의 성질 탐구 (40분)"], ["중1 과학 · 50분", "중1 과학 · 40분"]];
  const lesson = turn("전체 40분으로 시간만 다시 맞춰 줘", { input: { history: [{ role: "user", content: "지도안 써 줘" }, { role: "assistant", content: `만들었습니다.\n[작성한 문서「${LESSON.title}」]\n${LESSON.content}` }] } });
  const card = { title: "기체의 성질 탐구 (40분)", writeMode: "refine", revises: LESSON.title };

  test("카드 이름을 새 시간으로 바꾸고 앞 판으로 접는다", async () => {
    const { complete } = plays(edit(NAME));
    expect((await editPriorDoc({ prepared: lesson, doc: LESSON, complete })).draft).toMatchObject(card);
  });

  test("문서 도구가 옛 이름을 단 카드를 내도 본문의 큰 제목에 맞춘다", async () => {
    const tool = (await import("../../../tools/defs/editDocument.tool.js")).default;
    const spy = jest.spyOn(tool, "handler").mockResolvedValue({ draft: { kind: "document", title: LESSON.title, content: LESSON.content.split("50분").join("40분"), writeMode: "refine" } });
    const { complete } = plays(edit(NAME));
    expect((await editPriorDoc({ prepared: lesson, doc: LESSON, complete })).draft).toMatchObject(card);
    spy.mockRestore();
  });

  test("확인에 걸려 한 번 더 고쳐도 카드 이름이 옛 시간으로 남지 않는다", async () => {
    const { complete, seen } = plays(edit([...NAME, ["| 풍선 | 5,000원 |", "| 풍선 | 7,000원 |"]]), edit([["| 합계 | 25,000원 |", "| 합계 | 27,000원 |"]]));
    const out = await editPriorDoc({ prepared: lesson, doc: LESSON, complete });
    expect(seen).toHaveLength(2);
    expect(out.draft).toMatchObject(card);
  });
});

test("빈칸을 채워 준 말은 날짜가 있어도 앞 문서의 일이다(#3223 149묶음)", () => {
  const minutes = [{ role: "user", content: "회의록 써 줘." }, { role: "assistant", content: "썼습니다.\n[작성한 문서「회의록」]\n# 회의록\n\n- 일시: (선생님이 채움)\n- 장소: (선생님이 채움)" }];
  const says = (message) => Boolean(editableDoc(turn(message, { input: { history: minutes } })));
  expect(says("일시는 1월 5일 화요일 오후 3시, 장소는 교무실이야. 참석은 나랑 오세영, 문태린.")).toBe(true);
  expect(says("1월 5일에 비가 온대.")).toBe(false);
  expect(says("일시가 언제였지?")).toBe(false);
});

describe("앞 글의 영어판", () => {
  const ask = (message) => turn(message);
  test("한국어로 영어 글을 달라는 말은 문서 스킬이 앞 글을 바탕으로 쓴다", async () => {
    const prepared = ask("영어로도 쉬운 말로 짧게 하나 줘.");
    const doc = editableDoc(prepared);
    expect(doc?.english).toBe(true);
    const seen = [];
    const dispatch = async (args) => {
      seen.push(JSON.stringify(args));
      return { text: "영어 글을 썼습니다.", draft: { kind: "document", title: "Notice", content: "# Notice\n\nWe start at 7 p.m. Please bring your child." }, usage: null };
    };
    const out = await workOnPriorDoc({ prepared, doc, complete: async () => ({ text: "", usage: null }), skillGate: {}, dispatch });
    expect(out.draft.content).toContain("7 p.m.");
    expect(seen[0]).toContain(doc.title);
  });
  test.each(["Please write it in English.", "영어로 보내는 게 나을까?", "영어로 바꿔서 보드에 올려 줘."])("맡지 않는다: %s", (message) => {
    expect(editableDoc(ask(message))?.english).toBeUndefined();
  });
});

test("고친 값이 든 제목도 바꾸고, 앞 이름을 revises로 남긴다", async () => {
  const sms = { title: "1월 14일 급식 안내 문자", content: "1월 14일(목) 급식이 없습니다. 도시락을 싸 주세요." };
  const complete = async () => ({ text: "<<<EDIT>>>\n<<<FIND>>>\n1월 14일(목) 급식이\n<<<TO>>>\n1월 15일(금) 급식이\n<<<TITLE>>>\n1월 15일 급식 안내 문자\n<<<ANSWER>>>\n15일로 바꿨습니다.\n<<<END>>>", usage: null });
  const out = await workOnPriorDoc({ prepared: turn("15일 금요일로 바뀌었어. 고쳐 줘"), doc: sms, complete });
  expect(out.draft).toMatchObject({ title: "1월 15일 급식 안내 문자", revises: sms.title });
  expect(out.draft.content).toContain("15일(금)");
});

test("새 문서 이름의 앞 숫자는 목록 번호가 아니면 지우지 않는다", () => {
  expect(readReply("<<<NEW>>>\n1. 2학년 활동지\n- 「1월 안내 문자」").names).toEqual(["2학년 활동지", "1월 안내 문자"]);
});
