/** 일정·알림·설정은 짧은 호출이 값을 뽑고 도구의 확인 카드로 끝낸다. 다른 일이 섞이거나 글에 넣으라는 말은 맡지 않는다. */
import { QUICK_ASK_TAIL } from "../../../core/handoffWords.js";
import { findQuick, makeQuickCard, readQuick } from "../quickDelegate.js";

const turn = (message, { history = [], page = {}, input = {} } = {}) => ({
  input: { message, history, ...input },
  ctx: { academyId: "acad", user: { _id: "a".repeat(24) }, now: new Date("2027-01-04T03:00:00Z"), timeZone: "Asia/Seoul", pageContext: { pageType: "calendar", ...page } },
});
const says = (...texts) => {
  const seen = [];
  return { seen, complete: async (req) => (seen.push(req), { text: texts[Math.min(seen.length, texts.length) - 1], usage: { totalTokens: 1 } }) };
};
const card = (...calls) => `<<<CARD>>>\n${JSON.stringify(calls)}`;
/** 도구 자리에 끼우는 가짜. 이름마다 정한 결과를 주고 부른 것을 적는다. */
const tools = (results = {}) => {
  const calls = [];
  const run = async (tool, at, args) => {
    calls.push({ name: tool.name, args });
    const out = results[tool.name];
    return typeof out === "function" ? out(args, calls) : out || { summary: "카드", confirmation: { id: `c${calls.length}` } };
  };
  return { calls, run };
};
const make = async (prepared, reply, fake = tools()) => {
  const quick = findQuick({ prepared });
  return makeQuickCard({ prepared, complete: reply.complete, quick, run: fake.run });
};
const names = (prepared) => findQuick({ prepared })?.tools.map((tool) => tool.name) || null;

test("답을 표지마다 읽는다. 모르는 도구나 깨진 값이면 읽지 못한 것이다", () => {
  const one = { tool: "create_calendar_event", args: { title: "상담" } };
  expect(readQuick(card(one))).toEqual({ act: "card", calls: [one] });
  expect(readQuick(`<<<CARD>>>\n${JSON.stringify(one)}`).calls).toEqual([one]);
  expect(readQuick("<<<PASS>>>").act).toBe("pass");
  expect(readQuick("<<<NEED>>>\n날짜와 시각").say).toBe(`「날짜와 시각」을 ${QUICK_ASK_TAIL}`);
  for (const text of [card({ tool: "send_message", args: {} }), "<<<CARD>>>\n[{깨짐", "그냥 쓴 글", '<<<ASK>>>\n{"question":"?","options":["하나"]}']) expect(readQuick(text).act).toBe("unread");
});

test("활동 이름에 든 「계획」은 문서를 쓰라는 말이 아니다. 활동 기간을 바꾸는 말은 설정 카드로 끝난다(174묶음)", () => {
  expect(names(turn("2학년 보드의 「겨울 방학 학습 계획 설문」 활동 기간을 1월 4일 9시부터 1월 15일 18시까지로 바꿔 줘"))).toEqual(["change_setting"]);
  expect(names(turn("2학년 과학 보드의 「기말고사 대비 학습 계획 설문」 활동 기간을 시작 2027년 1월 4일 오전 9시, 마감 2027년 1월 15일 오후 6시로 바꿔 줘."))).toEqual(["change_setting"]);
  expect(names(turn("기말고사 감독 회의 일정 1월 8일 3시에 넣어 줘"))).not.toBeNull();
  expect(names(turn("학습 계획서 만들어 줘. 기간은 1월 4일부터야"))).toBeNull();
});

test("거꾸로 된 날짜를 되물은 뒤 고쳐 준 값은 처음 부탁과 합쳐 카드로 잇는다(176묶음)", async () => {
  const first = "「생태 보고서」 활동 기간을 1월 11일 9시부터 1월 5일 18시까지로 바꿔 줘";
  const change = { summary: "찾음", settings: [{ id: "activity.period", value: "시작 ~ 마감", current: "없음" }] };
  const asked = await make(turn(first), says("<<<TELL>>>\n마감이 시작보다 빠릅니다. 어느 날짜가 맞나요?"), tools({ find_settings: change }));
  expect(asked.text).toBe(`마감이 시작보다 빠릅니다. 어느 날짜가 맞나요? ${QUICK_ASK_TAIL}`);
  const next = turn("아 마감 잘못 썼다. 1월 15일 오후 6시야.", { history: [{ role: "user", content: first }, { role: "assistant", content: asked.text }] });
  expect(names(next)).toContain("change_setting");
  expect(findQuick({ prepared: next }).message).toContain("1월 11일 9시");
});

test("시작이 마감보다 늦은 기간은 모델을 부르지 않고 바로 되묻는다. 답한 말이면 다시 묻지 않는다(#4107)", async () => {
  const said = "2학년 과학 보드의 「기말고사 대비 학습 계획 설문」 활동 기간을 시작 2027년 1월 10일 오전 9시, 마감 2027년 1월 5일 오후 6시로 바꿔 줘.";
  const reply = says("<<<PASS>>>");
  const asked = await make(turn(said), reply);
  expect(reply.seen).toHaveLength(0);
  expect(asked.text).toBe(`마감(1월 5일)이 시작(1월 10일)보다 앞이라 그대로 바꿀 수 없습니다. 맞는 날짜를 ${QUICK_ASK_TAIL}`);
  const found = { summary: "찾음", settings: [{ id: "activity.period", value: "시작 ~ 마감", current: "없음" }] };
  const swap = { tool: "change_setting", args: { setting: "activity.period", value: "2027-01-05 18:00 ~ 2027-01-10 09:00" } };
  const next = turn("아 둘을 서로 바꿔 적었네. 바꿔서 해 줘", { history: [{ role: "user", content: said }, { role: "assistant", content: asked.text }] });
  expect((await make(next, says(card(swap)), tools({ find_settings: found }))).confirmation).toBeTruthy();
});

test("일정을 넣는 말은 한 번 불러 바로 카드를 낸다. 말하지 않은 끝 시각을 밝힌다", async () => {
  const fake = tools();
  const reply = says(card({ tool: "create_calendar_event", args: { title: "3학년 진로 상담", date: "2027-01-08", startTime: "15:00" } }));
  const out = await make(turn("1월 8일 3시에 3학년 진로 상담 일정 넣어 줘"), reply, fake);
  expect(reply.seen).toHaveLength(1);
  expect(reply.seen[0].messages[0].content).toContain("오늘: 2027-01-04 (월)");
  expect(fake.calls.map((one) => one.name)).toEqual(["create_calendar_event"]);
  expect(out.confirmation).toEqual({ id: "c1" });
  expect(out.text).toBe("끝나는 시각은 말씀이 없어 한 시간으로 두었습니다. 확인 카드를 누르면 저장됩니다.");
});

test("고치고 지우는 말은 먼저 일정을 찾는다. 여럿이면 묻고, 없으면 없다고 말한다", async () => {
  const event = { id: "b".repeat(24), title: "회의" };
  const fake = tools({ get_my_calendar: { summary: "1건", events: [event] } });
  const find = '<<<FIND>>>\n{"start":"2027-01-12","end":"2027-01-12"}';
  const reply = says(find, card({ tool: "delete_my_calendar_event", args: { id: event.id } }));
  const out = await make(turn("12일 회의 삭제해줘"), reply, fake);
  expect(reply.seen[1].messages.at(-1).content).toContain(event.id);
  expect([out.text, out.toolNames]).toEqual(["확인 카드를 누르면 지워집니다.", ["get_my_calendar", "delete_my_calendar_event"]]);
  const ask = tools({ ask_user: (args) => ({ ask: { question: args.question, options: args.options } }) });
  const chosen = await make(turn("회의 지워 줘. 일정에 있어"), says(find, '<<<ASK>>>\n{"question":"어느 회의인가요?","options":["12일 10시","12일 14시"]}'), ask);
  expect(chosen.ask.options.map((one) => one.label)).toEqual(["12일 10시", "12일 14시"]);
  expect((await make(turn("12일 회의 삭제해줘"), says(find, "<<<TELL>>>\n12일에는 회의 일정이 없습니다."), fake)).text).toBe("12일에는 회의 일정이 없습니다.");
});

test("도구가 카드를 못 만들면 까닭을 주고 다시 받는다. 끝내 안 되거나 넘긴 말이면 에이전트가 한다", async () => {
  const bad = tools({ create_calendar_event: (_args, calls) => (calls.length === 1 ? { summary: "끝이 시작보다 빠릅니다", error: "INVALID_INPUT" } : { confirmation: { id: "ok" } }) });
  const reply = says(card({ tool: "create_calendar_event", args: { title: "회의", date: "2027-01-05" } }));
  expect((await make(turn("내일 회의 일정 넣어 줘"), reply, bad)).confirmation.id).toBe("ok");
  expect(reply.seen[1].messages.at(-1).content).toContain("끝이 시작보다 빠릅니다");
  const never = tools({ create_calendar_event: { summary: "안 됨", error: "X" } });
  expect(await make(turn("내일 회의 일정 넣어 줘"), says(card({ tool: "create_calendar_event", args: {} })), never)).toMatchObject({ usage: { totalTokens: 5 }, why: "no-card" });
  expect((await make(turn("빈 시간 찾아서 상담 일정 잡아 줘"), says("<<<PASS>>>"))).why).toBe("pass");
});

test("설정은 코드가 먼저 찾아 지금 값을 주고 한 번 불러 카드를 낸다. 다른 도구의 설정이면 넘긴다", async () => {
  const row = { id: "calendar.visibleDays", label: "일정 주간 보기 표시 요일", value: "요일 목록", current: "월~일" };
  const fake = tools({ find_settings: { summary: "calendar.visibleDays 지금: 월~일", settings: [row] } });
  const reply = says(card({ tool: "change_setting", args: { setting: row.id, value: "월~금" } }));
  const out = await make(turn("일정에서 주말은 안 보이게 해 줘"), reply, fake);
  expect(reply.seen[0].messages[0].content).toContain("지금: 월~일");
  expect(out.text).toBe("확인 카드를 누르면 바뀝니다.");
  const board = says("<<<PASS>>>");
  expect(await make(turn("주간 보기를 월~금으로 바꿔 줘"), board, tools({ find_settings: { summary: "보드 설정", settings: [row], redoWith: "manage_board" } }))).toEqual({ usage: null, why: "no-setting" });
  expect(board.seen).toHaveLength(0);
});

test("앞 카드를 고치는 짧은 말이면 앞 카드의 값을 주고 같은 갈래의 도구만 둔다", async () => {
  const openCard = { id: "c1", items: [{ toolName: "create_calendar_event", input: { title: "상담", date: "2027-01-08", startTime: "15:00" } }] };
  const prepared = turn("4시로 바꿔 줘", { page: { openCard } });
  const reply = says(card({ tool: "create_calendar_event", args: { title: "상담", date: "2027-01-08", startTime: "16:00" } }));
  expect((await make(prepared, reply)).confirmation).toBeTruthy();
  expect(reply.seen[0].messages[0].content).toContain("15:00");
  expect(names(prepared)).not.toContain("change_setting");
  const other = { id: "c1", items: [{ toolName: "send_message", input: {} }] };
  expect(names(turn("내일 3시 회의 일정 넣어 줘", { page: { openCard: other } }))).toBeNull();
  expect(names(turn("이 일정으로 회의록 써 줘", { page: { openCard } }))).toBeNull();
});

test("빠진 날짜를 물은 다음 말은 처음 부탁과 합쳐 읽는다", () => {
  const history = [{ role: "user", content: "교무회의 일정 넣어 줘" }, { role: "assistant", content: `「날짜」를 ${QUICK_ASK_TAIL}` }];
  expect(findQuick({ prepared: turn("내일 3시", { history }) }).message).toBe("교무회의 일정 넣어 줘\n내일 3시");
});

const DECK = { priorSources: { deck: { title: "발표", content: "{}" } } };
test.each([
  ["발표에 넣으라는 말", "마지막 쪽에 다음 일정 넣어 줘. 5월 20일 오후 3시 소감 나누기.", { page: DECK }],
  ["발표 편집 화면", "마지막 쪽에 일정 넣어 줘", { page: { pageType: "deck" } }],
  ["바로 앞에 만든 문서", "2월 5일 일정도 넣어 줘", { history: [{ role: "assistant", content: "[작성한 문서「안내문」]\n본문" }] }],
  ["챗봇 기록에 남은 앞 초안", "2월 5일 일정도 넣어 줘", { history: [{ role: "assistant", content: "[이전 에이전트 결과] 안내문을 썼습니다." }] }],
  ["묻는 말", "내일 일정 뭐 있어?", {}],
  ["문서를 쓰는 말", "내일 체험학습 가정통신문 써 줘", {}],
  ["강의실 예약", "과학실 내일 3교시 예약해줘", {}],
  ["영어", "Add a meeting tomorrow at 3pm", {}],
  ["첨부", "이 일정 넣어 줘", { input: { attachments: [{ key: "a" }] } }],
  ["이미 넘긴 말", "내일 회의 일정 넣어 줘", { history: [{ role: "assistant", content: "에이전트로 이어서 할까요?" }] }],
])("맡지 않는다: %s", (_name, message, extra) => {
  expect(names(turn(message, extra))).toBeNull();
});

test("발표를 만든 뒤라도 캘린더를 짚어 말하면 맡는다", () => {
  expect(names(turn("이 발표 날 캘린더에 일정으로 넣어 줘", { page: DECK }))).toContain("create_calendar_event");
});

test("말한 이름과 제목이 전혀 다른 일정을 고르면 한 번 더 살피게 한다", async () => {
  const id = "c".repeat(24);
  const fake = tools({ get_my_calendar: { summary: "1건", events: [{ id, title: "교직원 회의" }] } });
  const wrong = card({ tool: "update_my_calendar_event", args: { id, startTime: "17:00" } });
  const find = '<<<FIND>>>\n{"start":"2027-01-04","end":"2027-01-04"}';
  const reply = says(find, wrong, "<<<TELL>>>\n오늘은 학부모 상담 일정이 없습니다.");
  const out = await make(turn("오늘 학부모 상담 5시로 옮겨 줘"), reply, fake);
  expect(reply.seen[2].messages.at(-1).content).toContain("「교직원 회의」의 제목이 교사의 말에 없습니다");
  expect([out.text, out.confirmation]).toEqual(["오늘은 학부모 상담 일정이 없습니다.", undefined]);
  expect((await make(turn("오늘 3시 반 일정 5시로 옮겨 줘"), says(find, wrong, wrong), fake)).confirmation).toBeTruthy();
});

test("「학부모 상담」, 「계획 회의」 일정은 문서를 쓰라는 말이 아니다", () => {
  for (const said of ["오늘 학부모 상담 일정 지워 줘", "오늘 학부모 상담 5시로 옮겨 줘", "금요일 2시에 체육대회 계획 회의 일정 넣어 줘"]) expect(names(turn(said))).toContain("update_my_calendar_event");
  expect(names(turn("회의록에 일정 추가해 줘"))).toBeNull();
});

test("「…하라고 알려 줘」는 알림을 만드는 말이고, 「일정 알려 줘」는 묻는 말이다", () => {
  expect(names(turn("모레 아침 8시에 생기부 점검하라고 알려 줘"))).toContain("create_reminder");
  expect(names(turn("내일 9시에 회의 있는지 알려 줘"))).toBeNull();
});

test("「확인 카드 준비하는 중」은 카드를 쓰게 된 때만 말한다", async () => {
  const stepsOf = async (said, answer) => {
    const steps = [];
    await make({ ...turn(said), onEvent: (_kind, { message }) => steps.push(message) }, says(answer));
    return steps;
  };
  expect(await stepsOf("내일 3시에 회의 일정 넣어 줘", card({ tool: "create_calendar_event", args: { title: "회의", date: "2027-01-05", startTime: "15:00" } }))).toEqual(["확인 카드 준비하는 중…"]);
  for (const told of ["<<<PASS>>>", "<<<NEED>>>\n날짜"]) expect(await stepsOf("내일 3시에 회의 일정 넣어 줘", told)).toEqual([]);
});

describe("이름을 부른 사람에게 1:1 메시지 보내기", () => {
  const SEND = "이서진 선생님에게 1:1 메시지로 「내일 회의는 3시입니다.」라고 보내 줘";
  const sent = { tool: "send_direct_message", args: { to: "이서진", message: "내일 회의는 3시입니다." } };

  test("한 번 불러 바로 카드를 낸다", async () => {
    const fake = tools();
    const reply = says(card(sent));
    const out = await make(turn(SEND), reply, fake);
    expect(reply.seen).toHaveLength(1);
    expect(fake.calls).toEqual([{ name: "send_direct_message", args: sent.args }]);
    expect(out).toMatchObject({ confirmation: { id: "c1" }, text: "확인 카드를 누르면 보냅니다." });
  });

  test("무엇을 내라는데 날짜가 없으면 답에 알린다", async () => {
    const out = await make(turn("이서진에게 계획서 제출하라고 메시지 보내 줘"), says(card({ ...sent, args: { to: "이서진", message: "계획서를 제출해 주세요." } })));
    expect(out.text).toContain("언제까지인지는 없습니다");
  });

  test("학교가 켜지 않았으면 이 길로 오지 않고, 글만 써 달라는 말·묻는 말도 오지 않는다", () => {
    const gate = { actor: { auth: "member", registrationRole: "teacher", role: "teacher", student: false }, flags: { alterDmEnabled: false, seasonActive: true }, chip: null };
    const mine = (flags) => (findQuick({ prepared: turn(SEND), skillGate: { ...gate, flags: { ...gate.flags, ...flags } } })?.tools || []).map((tool) => tool.name);
    expect(mine({})).not.toContain("send_direct_message");
    expect(mine({ alterDmEnabled: true })).toContain("send_direct_message");
    expect(names(turn("이서진 선생님이 메시지 보냈어?")) || []).not.toContain("send_direct_message");
    for (const said of ["학부모께 보낼 메시지 써 줘", "이서진 선생님 메시지 읽고 답장 써 줘", "안 읽은 1:1 메시지 정리해 줘"]) expect(names(turn(said)) || []).not.toContain("send_direct_message");
  });
});

describe("활동을 안 낸 사람에게 알림 보내기", () => {
  const ASK = "모둠 자료 조사 계획서 안 낸 학생들한테 알림 보내 줘";

  test("명단을 찾으러 넘기지 않고 도구의 카드를 바로 낸다", async () => {
    const fake = tools();
    const out = await make(turn(ASK), says(card({ tool: "remind_responses", args: { activity: "모둠 자료 조사 계획서" } })), fake);
    expect(fake.calls).toEqual([{ name: "remind_responses", args: { activity: "모둠 자료 조사 계획서" } }]);
    expect(out).toMatchObject({ confirmation: { id: "c1" }, text: "확인 카드를 누르면 보냅니다." });
  });

  test("모두 냈으면 카드 없이 그 사실을 말한다", async () => {
    const reply = says(card({ tool: "remind_responses", args: { activity: "안전 서약" } }), "<<<TELL>>>\n모두 냈습니다.");
    const out = await make(turn("안전 서약 안 낸 학생들한테 알림 보내 줘"), reply, tools({ remind_responses: { error: "INVALID_INPUT", summary: "모두 냈습니다. 알림을 보낼 사람이 없습니다." } }));
    expect(out.confirmation).toBeUndefined();
    expect(out.text).toBe("모두 냈습니다.");
  });

  test.each(["참가 신청 안 낸 학생에게 내 달라고 알려 줘", "실험실 안전 서약 안 낸 학생들한테 알림 보내 줘", ASK])("맡는다: %s", (said) => expect(names(turn(said))).toContain("remind_responses"));
  test.each(["계획서 안 낸 사람 이름 알려 줘", "안 낸 학생이 몇 명인지 알려 줘", "안 낸 학생들에게 보낼 문자 써 줘"])("묻거나 글만 쓰라는 말은 맡지 않는다: %s", (said) => expect(names(turn(said))).toBeNull());
});

test("「학생」이라는 말만으로 설정을 바꾸는 말로 보지 않는다", () => {
  for (const said of ["하늘이 학생 칭찬하는 말 두 줄 적어 줘", "결석한 학생 세 명 이름 표에 넣어 줘"]) expect(names(turn(said))).toBeNull();
  expect(names(turn("학생 수강신청 권한 열어 줘"))).toEqual(["change_setting"]);
});

describe("학교 관리자 지정", () => {
  const ASK = "이서진 선생님을 학교 관리자로 바꿔 줘";
  const reply = () => says(card({ tool: "manage_school_user", args: { level: "manager", people: ["이서진"] } }));
  const as = (auth) => { const one = turn(ASK); return { ...one, ctx: { ...one.ctx, user: { ...one.ctx.user, auth } } }; };

  test("아카데미 관리자면 바로 확인 카드를 낸다", async () => {
    const fake = tools();
    const out = await make(as("admin"), reply(), fake);
    expect(out.confirmation).toBeTruthy();
    expect(fake.calls).toEqual([{ name: "manage_school_user", args: { level: "manager", people: ["이서진"] } }]);
  });

  test("정할 수 없는 사람에게는 도구를 부르지 않고 누가 하는 일인지 답한다", async () => {
    const fake = tools();
    const out = await make(as("member"), reply(), fake);
    expect(out.confirmation).toBeUndefined();
    expect(out.text).toContain("아카데미 관리자만");
    expect(fake.calls).toEqual([]);
  });

  test("누가 관리자인지 묻는 말과 안내문을 쓰라는 말은 받지 않는다", () => {
    for (const said of ["학교 관리자가 누구야?", "학교 관리자께 드릴 공문 써 줘"]) expect(names(turn(said)) || []).not.toContain("manage_school_user");
  });
});
