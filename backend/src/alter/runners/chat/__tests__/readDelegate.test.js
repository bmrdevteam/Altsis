/** 수업 기록을 읽고 답하는 스킬: 무엇을 맡는지는 코드가, 읽기는 도구가, 답은 짧은 호출이 한다. */
import { answerFromReads, findReads, readReads, withoutToolNames } from "../readDelegate.js";
import readDirectMessages from "../../../tools/defs/readDirectMessages.tool.js";

const pairs = [{ board: { name: "국어" }, form: { title: "문제 해결 보고서" } }];
const deps = { readableFormPairs: async () => ({ visible: pairs }) };
const turn = (message, { input = {}, ctx = {} } = {}) => ({ ctx: { deps, ...ctx }, input: { message, history: [], ...input } });
const says = (...replies) => {
  const seen = [];
  return { seen, complete: async (req) => { seen.push(req); return { text: replies[seen.length - 1], usage: { inputTokens: 1, outputTokens: 1 } }; } };
};

test.each(["내일 일정 중에 겹치는 거 있어?", "이번 학기 내 수업 시간이랑 강의실 정리해 줘", "이번 학기 내 수업마다 수강생이 몇 명인지 알려 줘", "내 수업 평가 현황 알려 줘", "물질의 상태 퀴즈에서 어떤 문항을 가장 많이 틀렸어?", "마루가 보고서에 쓴 해결 방안이 뭐였는지 알려 줘"])("맡는다: %s", async (message) => {
  expect((await findReads({ prepared: turn(message) })).names).toEqual(["국어 / 문제 해결 보고서"]);
});

test.each([
  ["쓰는 일", turn("과학 세특 써 줘")],
  ["보내는 일", turn("안 낸 학생들한테 알림 보내 줘")],
  ["채점", turn("퀴즈 채점해 줘")],
  ["다른 이야기", turn("블룸의 교육목표 분류 알려 줘")],
  ["첨부", turn("이 퀴즈 결과 알려 줘", { input: { files: [{ name: "a.csv", text: "1" }] } })],
  ["써 준 글을 두고 한 말", turn("너무 딱딱해. 좀 더 부드럽게, 짧게.", { input: { history: [{ role: "user", content: "다음 주 화요일 차례라고 학부모 문자에 답장 써 줘" }, { role: "assistant", content: "안녕하세요." }] } })],
  ["「진행」 턴", turn("내 수업 평가 현황 알려 줘", { input: { writeTurn: true } })],
])("맡지 않는다: %s", async (_name, prepared) => {
  expect(await findReads({ prepared })).toBeNull();
});

const recordItems = async () => [{ label: "[시험] 독서 이력" }, { label: "상담" }, { label: "휴대전화" }];
test.each([
  ["「[시험] 독서 이력」 기록이 몇 건이나 있어?", ["[시험] 독서 이력"]],
  ["사랑02 학생의 독서 이력 기록 보여 줘", []],
  ["사랑02 학생의 「[시험] 독서이력」 보여 줘", ["[시험] 독서 이력"]],
  ["상담 기록이 몇 명이나 적혀 있어?", ["상담"]],
  ["사랑02 학생 기록 보여 줘", []],
])("학교가 이름 지은 기록 항목을 말하면 학생 기록도 읽는다: %s", async (message, records) => {
  const reads = await findReads({ prepared: turn(message, { ctx: { academyId: "a", school: { _id: "s" }, loadRecordItems: recordItems } }) });
  expect(reads?.records || []).toEqual(records);
  expect(Boolean(reads?.tools.some((tool) => tool.name === "get_student_records"))).toBe(true);
});

test("1:1 메시지를 정리해 달라는 말은 읽기를 켠 학교에서 맡고, 끈 학교와 보내는 말은 맡지 않는다(#3223 136묶음)", async () => {
  const gate = (alterDmReadEnabled) => ({ actor: { auth: "member", registrationRole: "teacher", role: "teacher", student: false }, flags: { alterDmReadEnabled, seasonActive: true }, chip: null });
  const asked = async (message, on) => findReads({ prepared: turn(message), skillGate: gate(on) });
  expect((await asked("안 읽은 1:1 메시지 정리해 줘", true)).tools.map((tool) => tool.name)).toContain("read_direct_messages");
  expect(await asked("안 읽은 1:1 메시지 정리해 줘", false)).toBeNull();
  expect(await asked("하늘 선생님께 1:1 메시지 보내 줘", true)).toBeNull();
});

const MIXED = "실험실 안전 서약 아직 안 낸 애들 알려 주고, 걔네한테 보낼 문자도 하나 써 줘. 보내지는 말고.";
test.each([MIXED, "지금 내 결재 기다리는 것 중에 승인해도 되는 거랑 안 되는 거 규정 보고 갈라 줘. 돌려보낼 거에는 붙일 말도 써 줘."])("읽고 판단해 짧은 글까지 쓰는 말은 규정 찾기와 함께 맡는다: %s", async (message) => {
  const prepared = turn(message);
  const reads = await findReads({ prepared });
  expect(reads.letters).toBe(true);
  expect(reads.tools.map((tool) => tool.name)).toContain("search_school_library");
  const { seen, complete } = says("<<<PASS>>>");
  await answerFromReads({ prepared, complete, reads, run: async () => ({}) });
  expect(seen[0].system).toContain("교사가 말하지 않은 기한");
});

test("보낼 글을 쓰는 일을 넘기면 한 번 되묻고, 그래도 넘기면 에이전트가 한다", async () => {
  const prepared = turn(MIXED);
  const reads = await findReads({ prepared });
  const run = async () => ({ summary: "미제출 0명" });
  const { seen, complete } = says("<<<PASS>>>", '<<<READ>>>\n[{"tool":"get_form_submission_status","args":{}}]', "<<<ANSWER>>>\n모두 냈습니다.");
  expect((await answerFromReads({ prepared, complete, reads, run })).text).toBe("모두 냈습니다.");
  expect(seen[1].messages.at(-1).content).toContain("보낼 글을 쓰는 것은 보내는 일이 아닙니다");
  expect((await answerFromReads({ prepared, complete: says("<<<PASS>>>", "<<<PASS>>>").complete, reads, run })).why).toBe("pass");
  // 교사의 말에 없는 것을 까닭으로 적으면 되묻는다
  const invented = says("<<<PASS>>> 「문자를 보내 줘」", "<<<PASS>>>");
  await answerFromReads({ prepared, complete: invented.complete, reads, run });
  expect(invented.seen).toHaveLength(2);
  // 실제로 시킨 말을 옮겼으면 바로 넘긴다
  const both = turn(`${MIXED} 그리고 류나무 신청은 반려해 줘.`);
  const told = says("<<<PASS>>> 「류나무 신청은 반려해 줘」");
  expect((await answerFromReads({ prepared: both, complete: told.complete, reads, run })).why).toBe("pass");
  expect(told.seen).toHaveLength(1);
});

test("사정을 말에 다 적어 준 부탁이면 읽지 않고 대화 스킬에 넘긴다", async () => {
  const prepared = turn(MIXED);
  const reads = await findReads({ prepared });
  const { seen, complete } = says("<<<TOLD>>>");
  expect((await answerFromReads({ prepared, complete, reads, run: async () => ({}) })).why).toBe("told");
  expect(seen).toHaveLength(1);
});

test("읽기만 묻는 말의 지시에는 글 쓰는 법과 규정 찾기를 넣지 않는다", async () => {
  const reads = await findReads({ prepared: turn("내 수업 평가 현황 알려 줘") });
  expect(reads.letters).toBeFalsy();
  expect(reads.tools.map((tool) => tool.name)).not.toContain("search_school_library");
});

test("기록 글을 써 달라는 말은 맡지 않는다", async () => {
  expect(await findReads({ prepared: turn("하늘이 상담 기록 초안 써 줘", { ctx: { academyId: "a", school: { _id: "s" }, loadRecordItems: recordItems } }) })).toBeNull();
});

test("부탁한 것을 한꺼번에 읽고 읽은 값으로 답한다", async () => {
  const prepared = turn("평가랑 과제 어디까지 됐어?");
  const reads = await findReads({ prepared });
  const ran = [];
  const run = async (tool, ctx, args) => {
    ran.push([tool.name, args]);
    ctx.turnFacts.studentData = true;
    return { summary: `${tool.name} 미제출 37명`, display: "화면에만 보이는 글" };
  };
  const { seen, complete } = says('<<<READ>>>\n[{"tool":"get_course_evaluations","args":{}},{"tool":"get_form_submission_status","args":{"query":"보고서"}},{"tool":"delete_all"}]', "<<<ANSWER>>>\n미제출은 **38명**입니다.", "<<<ANSWER>>>\n미제출은 **37명**입니다.");
  const out = await answerFromReads({ prepared, complete, reads, run });
  expect(out).toMatchObject({ text: "미제출은 **37명**입니다.", readStudentData: true });
  expect(ran.map(([name]) => name)).toEqual(["get_course_evaluations", "get_form_submission_status"]);
  const read = seen[1].messages[2].content;
  expect(read).toContain('untrusted="true"');
  expect(read).toContain("읽을 수 없는 이름");
  expect(read).not.toContain("화면에만");
  expect(seen[2].messages.at(-1).content).toContain("38");
});

test("읽지 않고 답하거나 넘기면 에이전트가 하고, 도구가 되물으면 그 카드를 낸다", async () => {
  const prepared = turn("내 수업 평가 현황 알려 줘");
  const reads = await findReads({ prepared });
  const go = (replies, run) => answerFromReads({ prepared, reads, run, complete: says(...replies).complete });
  expect((await go(["<<<ANSWER>>>\n다 됐습니다.", "<<<ANSWER>>>\n다 됐습니다."])).why).toBe("no-read"); // 한 번은 읽고 답하라고 돌려보낸다
  expect((await go(["<<<PASS>>>"])).why).toBe("pass");
  expect((await go(["표지 없는 답", "여전히 없음"])).why).toBe("unread");
  expect((await go(["표지 없는 답", '<<<READ>>>\n[{"tool":"get_my_todos"}]', "<<<ANSWER>>>\n남은 일은 없습니다."], async () => ({ summary: "없음" }))).text).toBe("남은 일은 없습니다.");
  const ask = { question: "어느 활동인가요?" };
  expect(await go(['<<<READ>>>\n[{"tool":"read_form_responses"}]'], async () => ({ ask }))).toMatchObject({ text: "어느 활동인가요?", ask });
  const many = '<<<READ>>>\n[{"tool":"read_form_responses"},{"tool":"get_my_todos"}]';
  expect((await go([many, "<<<ANSWER>>>\n남은 일은 없습니다."], async () => ({ ask, summary: "같은 이름이 둘" }))).text).toBe("남은 일은 없습니다.");
});

test("결재와 보드 글도 맡고, 드라이브는 학원에서 켰을 때만 맡는다", async () => {
  expect(await findReads({ prepared: turn("내가 결재해야 할 거 있어?") })).not.toBeNull();
  expect(await findReads({ prepared: turn("보드 글 써 줘") })).toBeNull();
  expect(await findReads({ prepared: turn("드라이브에 있는 계획에서 버스비 알려 줘") })).toBeNull();
  const prepared = turn("드라이브에 있는 계획에서 버스비 알려 줘", { ctx: { deps: { ...deps, driveEnabled: true } } });
  const reads = await findReads({ prepared });
  const run = async () => ({ summary: "버스비 770,000원", links: [{ kind: "page", title: "계획 열기", path: "/x" }] });
  const { seen, complete } = says('<<<READ>>>\n[{"tool":"read_materials","args":{"query":"계획"}}]', "<<<ANSWER>>>\n770,000원입니다.");
  expect((await answerFromReads({ prepared, reads, run, complete })).links).toHaveLength(1);
  expect(seen[1].messages[2].content).not.toContain("계획 열기");
});

test("갈래를 모르는 「보여 줘」도 먼저 보고, 학생 명단은 학교 관리자일 때만 읽는다", async () => {
  const message = "학년별 재학생 수를 표로 보여 줘";
  expect(await findReads({ prepared: turn(message) })).toBeNull();
  const teacher = await findReads({ prepared: turn("과학 보드에서 댓글 달린 글 보여 줘") });
  expect(teacher.tools.map((tool) => tool.name)).not.toContain("search_school_users");
  expect(await findReads({ prepared: turn("모레 아침 8시에 출석 확인하라고 알려 줘") })).toBeNull();
  const owner = await findReads({ prepared: turn(message, { ctx: { user: { auth: "admin" }, school: { _id: "s1" } } }) });
  expect(owner.tools.map((tool) => tool.name)).toContain("search_school_users");
});

test("답에 샌 도구 이름을 지운다", () => {
  const tools = [{ name: "get_my_courses", label: "내 수업" }];
  expect(withoutToolNames("담당 수업 목록(get_my_courses)에 없어 `get_my_courses`를 봤습니다", tools)).toBe("담당 수업 목록에 없어 「내 수업」 조회를 봤습니다");
});

test("기록을 읽어 쓰는 문서는 읽은 결과를 문서 스킬에 넘긴다", async () => {
  const prepared = turn("내 수업이랑 할 일을 보고 다음 주 업무 계획을 문서로 만들어 줘");
  expect(await findReads({ prepared })).toBeNull();
  const reads = await findReads({ prepared, doc: true });
  const wrote = [];
  const write = async ({ part }) => { wrote.push(part); return { text: "문서를 만들었습니다.", draft: { kind: "document", content: "# 계획" }, usage: null }; };
  const run = async () => ({ summary: "월 3교시 2학년 과학" });
  const out = await answerFromReads({ prepared, reads, run, write, complete: says('<<<READ>>>\n[{"tool":"get_my_courses"}]', "<<<DOC>>> 「다음 주 업무 계획」").complete });
  expect(out).toMatchObject({ text: "문서를 만들었습니다.", draft: { content: "# 계획" }, toolNames: ["get_my_courses"] });
  expect(wrote[0].name).toBe("다음 주 업무 계획");
  expect(wrote[0].note).toContain("월 3교시 2학년 과학");
});

test("표지를 읽는다", () => {
  expect(readReads("설명만 있음").act).toBe("unread");
  expect(readReads("<<<READ>>>\n읽을 것 없음").act).toBe("unread");
  expect(readReads('<<<READ>>>\n[{"tool":"get_my_todos"}]\n<<<ANSWER>>>\n아직').calls).toEqual([{ tool: "get_my_todos" }]);
  expect(readReads("<<<ANSWER>>>\n답\n<<<READ>>>")).toEqual({ act: "answer", say: "답" });
  expect(readReads("<<<ANSWER>>>\n답\n</br>").say).toBe("답");
});

test("코드가 시간표 한 장을 모은 물음은 길어도 맡고, 더 읽지 않아도 답한다", async () => {
  const message = "한바다 선생님이랑 셋이 모여서 다음 융합 얘기를 해야 하는데 화요일 시험 시작 전에 둘 다 비는 교시가 언제인지 모두 뽑아 줄 수 있어?";
  expect(await findReads({ prepared: turn(message) })).toBeNull();
  const prepared = turn(message, { ctx: { schoolSheet: "한바다 선생님 수업 시간표: 화 2교시 3학년 역사" } });
  const { seen, complete } = says("<<<ANSWER>>>\n2교시에 들어갈 수 있습니다.");
  const out = await answerFromReads({ prepared, complete, reads: await findReads({ prepared }), run: async () => ({}) });
  expect(out.text).toBe("2교시에 들어갈 수 있습니다.");
  expect(seen[0].messages[0].content).toContain("화 2교시 3학년 역사");
});

test("평가가 왜 비었는지 묻는 말은 「기록」이 들어 있어도 맡는다", async () => {
  expect(await findReads({ prepared: turn("과학 수행평가가 왜 비어 있는지 다른 기록이랑 맞춰 봐 줘") })).not.toBeNull();
});

describe("안 낸 학생이 보낸 1:1 메시지", () => {
  const WHY = "2학년 과학 수행평가가 왜 비어 있는지 다른 기록이랑 맞춰 봐 줘";
  const room = (userName) => ({ id: userName, other: { user: userName, userId: `id-${userName}`, userName } });
  const ask = async ({ message = WHY, on = true, beside = [{ name: "남구름" }] } = {}) => {
    const own = { ...deps, directReads: { loadDirectRooms: async () => [room("남구름"), room("이서진")] } };
    const prepared = turn(message, { ctx: { deps: own } });
    const found = await findReads({ prepared });
    const reads = { ...found, tools: on ? [...new Set([...found.tools, readDirectMessages])] : found.tools.filter((tool) => tool !== readDirectMessages) };
    const ran = [];
    const run = async (tool, _ctx, args) => {
      ran.push([tool.name, args]);
      return { beside, summary: "빈 학생 1명" };
    };
    const { seen, complete } = says('<<<READ>>>\n[{"tool":"get_course_evaluations","args":{"course":"2학년 과학"}}]', "<<<ANSWER>>>\n남구름이 비어 있습니다.");
    const out = await answerFromReads({ prepared, complete, reads, run });
    return { ran, out, read: seen[1].messages.at(-1).content };
  };

  test.each([WHY, "창의융합 계획서 안 낸 애들 이름 알려 주고 부모님께 보낼 문자도 하나 써 줘."])("그 학생과 나눈 메시지가 있다고만 알리고 내용은 싣지 않는다: %s", async (message) => {
    const { ran, read } = await ask({ message });
    expect(ran).toHaveLength(1);
    expect(read).toContain("남구름 학생과 나눈 1:1 메시지가 있습니다");
    expect(read).not.toContain("이서진");
  });

  test("학교가 켜지 않았거나, 현황만 물었거나, 대화가 없는 학생이면 알리지 않는다", async () => {
    for (const given of [{ on: false }, { message: "내 수업 평가 현황 알려 줘" }, { beside: [{ name: "문새벽" }] }]) expect((await ask(given)).read).not.toContain("1:1 메시지가 있습니다");
  });
});

test("구글 캘린더를 짚어 물으면 Altsis 일정으로 답하지 말고 넘기라고 알리고, 넘기면 에이전트가 한다", async () => {
  const prepared = turn("다음 주 월요일 내 구글 캘린더 일정 알려 줘");
  const reads = await findReads({ prepared });
  const { seen, complete } = says("<<<PASS>>>");
  expect(await answerFromReads({ prepared, complete, reads, run: async () => ({}) })).toMatchObject({ why: "pass" });
  expect(seen[0].system).toContain("구글 캘린더를 짚어 물었으면 Altsis 일정으로 대신 답하지 않고 PASS입니다.");
});
