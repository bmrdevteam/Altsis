/** 준 자료로 셈하는 스킬: 무엇을 맡는지는 코드가, 셈은 run_code가, 답은 짧은 호출이 한다. */
import { jest } from "@jest/globals";
import { findData, findTalk, missedTargets, readData, strayNumbers, workOnData } from "../dataDelegate.js";
import { readStudentList } from "../studentList.js";
import { delegableKind, editableDoc } from "../docDelegate.js";

const TABLE = "이름,반,점수\n가온,1,78\n나루,1,92\n다솜,2,45\n라온,2,88";
const turn = (message, { input = {}, ctx = {} } = {}) => ({ ctx, input: { message, history: [], ...input } });
const file = { name: "점수.csv", text: TABLE };
const attached = { files: [file], attachments: [{ kind: "text", name: "점수.csv", text: TABLE }] };
const says = (...replies) => {
  const seen = [];
  return { seen, complete: async (req) => { seen.push(req); return { text: replies[seen.length - 1], usage: { inputTokens: 1, outputTokens: 1 } }; } };
};

test("첨부 표나 말에 적은 수가 있으면 맡고, 이어지는 말은 앞에서 준 수가 있을 때만 맡는다", () => {
  expect(findData({ prepared: turn("반 평균 내 줘", { input: attached }) })).toEqual({ files: [file] });
  expect(findData({ prepared: turn(`반 평균 내 줘\n${TABLE}`) })).toEqual({ files: [] });
  const history = [{ role: "user", content: `반 평균 내 줘\n${TABLE}\n마루,2,70\n바론,1,66` }, { role: "assistant", content: "1반 78.7점" }];
  expect(findData({ prepared: turn("다솜이 80점으로 늦게 냈어. 다시 알려 줘", { input: { history } }) })).toEqual({ files: [] });
  const RULES = "- 가온과 나린은 같은 모둠\n- 다온과 라온은 다른 모둠\n- 모둠장은 가온, 다온\n- 마루는 다온네";
  expect(findData({ prepared: turn(`모둠 나눠 줘\n${RULES}`) })).toEqual({ files: [] }); // 수가 없어도 조건을 줄마다 적어 주었다
  expect(findData({ prepared: turn("모둠 나눠 줘\n가온과 나린은 같은 모둠") })).toBeNull();
  expect(findData({ prepared: turn("고마워", { input: { history } }) })).toBeNull();
  const asked = (message) => findData({ prepared: turn(message, { input: { history } }) });
  expect(asked("2반 평균은 얼마야?")).toEqual({ files: [] }); // 수 없이 앞 자료를 물어도 맡는다
  expect(asked("간식비 총 얼마야? 주말 빼고.")).toEqual({ files: [] });
  expect(asked("내일 회의 몇 시야?")).toBeNull();
});

test.each([
  ["적은 수가 없는 말", turn("우리 반 평균 알려 줘")],
  ["사진", turn("이거 셈해 줘", { input: { files: [file], attachments: [{ kind: "image" }] } })],
  ["읽지 못한 파일", turn("이거 셈해 줘", { input: { attachments: [{ kind: "text", name: "빈 파일" }] } })],
  ["영어", turn("Please average these scores by class", { input: attached })],
  ["「진행」 턴", turn("반 평균 내 줘", { input: { ...attached, writeTurn: true } })],
])("맡지 않는다: %s", (_name, prepared) => {
  expect(findData({ prepared })).toBeNull();
});

test("코드가 셈한 값으로 답한다", async () => {
  const { seen, complete } = says("<<<CODE>>>\n```javascript\nconst rows = FILES[0].text.split('\\n').slice(1).map((r) => r.split(','));\nconsole.log('1반 평균', (rows.filter((r) => r[1] === '1').reduce((s, r) => s + Number(r[2]), 0) / 2).toFixed(1));\n```", "<<<ANSWER>>>\n1반 평균은 **85.0점**입니다.");
  const out = await workOnData({ prepared: turn("1반 평균 내 줘", { input: attached }), complete, data: { files: [file] } });
  expect(out.text).toBe("1반 평균은 **85.0점**입니다.");
  expect(out.toolNames).toEqual(["run_code"]);
  expect(seen[1].messages.at(-1).content).toContain("85.0");
});

test("답에 없는 수를 적으면 한 번 다시 쓰게 하고, 넘기면 에이전트가 한다", async () => {
  const { seen, complete } = says("<<<ANSWER>>>\n평균은 83.7점입니다.", "<<<ANSWER>>>\n가장 높은 점수는 92점입니다.");
  const args = { prepared: turn("가장 높은 점수는?", { input: attached }), data: { files: [file] } };
  expect((await workOnData({ ...args, complete })).text).toBe("가장 높은 점수는 92점입니다.");
  expect(seen[1].messages.at(-1).content).toContain("83.7");
  const passed = await workOnData({ ...args, complete: says("<<<PASS>>>").complete });
  expect(passed.text).toBeUndefined();
  expect(passed.why).toBe("pass");
});

test("문서도 부탁했으면 셈한 결과를 문서 스킬에 넘긴다", async () => {
  const wrote = [];
  const write = async ({ part }) => { wrote.push(part); return { text: "문서를 만들었습니다.", draft: { kind: "document", content: "# 성적 분석" }, usage: null }; };
  const out = await workOnData({ prepared: turn("분석하고 문서로도", { input: attached }), complete: says("<<<ANSWER>>>\n가장 높은 점수는 92점입니다.\n<<<DOC>>> 「점수 정리」").complete, data: { files: [file] }, write });
  expect(out.draft.content).toBe("# 성적 분석");
  expect(out.text).toBe("가장 높은 점수는 92점입니다.\n\n문서를 만들었습니다.");
  expect(wrote[0].name).toBe("점수 정리");
  expect(wrote[0].note).toContain("92점");
});

test("셈과 함께 글을 두세 편 부탁했으면 편마다 넘기고 답은 길어도 남긴다", async () => {
  const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
  const wrote = [];
  const write = async ({ part }) => { wrote.push(part.name); return { text: `${part.name} 됨`, draft: { kind: "document", title: part.name, content: `# ${part.name}` }, usage: null }; };
  const long = `92점이 가장 높습니다.${" 표 설명입니다.".repeat(60)}`;
  const go = (docs, by = write) => workOnData({ prepared: turn("분석하고 안내, 대본도", { input: attached }), complete: says(`<<<ANSWER>>>\n${long}\n${docs.map((one) => `<<<DOC>>> ${one}`).join("\n")}`).complete, data: { files: [file] }, write: by });
  const out = await go(["학부모 안내", "여는 말 대본"]);
  expect(wrote).toEqual(["학부모 안내", "여는 말 대본"]);
  expect(out.text.startsWith(long)).toBe(true);
  expect(out.text).not.toContain("DOC");
  expect(out.draft.earlier).toHaveLength(1);
  expect(await go(["가", "나", "다", "라"])).toMatchObject({ why: "too-many" });
  expect(await go(["학부모 안내", "대본"], async ({ part }) => (part.name === "대본" ? null : write({ part })))).toMatchObject({ why: "no-new-draft" });
  templates.mockRestore();
});

test("수를 견줄 때 쉼표·반올림·작은 수는 봐준다", () => {
  expect(strayNumbers("합계 1,234원, 3반, 72.0점, 86%", "1234 72.04 85.71")).toEqual([]);
  expect(strayNumbers("합계 1,235원", "1234")).toEqual([1235]);
  expect(readData("설명부터 씁니다").act).toBe("unread");
  expect(readData("먼저 찾아봅니다.\n<<<CODE>>>\nconsole.log(1)")).toEqual({ act: "code", code: "console.log(1)" });
  expect(readData("<<<ANSWER>>>\n합계 10원\n<<<DOC>>> 구입 요청서\n</br>")).toEqual({ act: "answer", say: "합계 10원", docs: ["구입 요청서"] });
  expect(readData("<<<ANSWER>>>\n<<<DOC>>> 구입 요청서")).toEqual({ act: "answer", say: "", docs: ["구입 요청서"] });
  expect(readData("<<<ANSWER>>>\n합계 10원\n<<<CODE>>>\nconst FILES = [];\n</br>").say).toBe("합계 10원");
  expect(readData("<<<ANSWER>>>\n합계 10원\n<<<CODE>>>가 아닌 셈 답입니다.").say).toBe("합계 10원");
});

test("결석한 사람 수가 든 결과 보고서와 「문항」이라는 말이 없는 형성평가도 문서 스킬이 맡는다", () => {
  const report = "행사 끝났어. 결과 보고서로 써 줘.\n- 참가 29명(결석 3명)";
  expect(delegableKind(turn(report))).toBe("report");
  const openCard = { id: "c1", items: [{ toolName: "submit_form_response", input: { total: 1000 } }] };
  expect(delegableKind(turn(report, { ctx: { pageContext: { openCard } } }))).toBe("report");
  expect(delegableKind(turn("안내문 써 줘", { ctx: { pageContext: { openCard } } }))).toBe("");
  expect(delegableKind(turn("형성평가 문서로 만들어 줘. 1번 객관식 30점, 2번 서술형 70점."))).toBe("exam");
  const history = [{ role: "user", content: "캠프 계획 써 줘" }, { role: "assistant", content: "만들었습니다.\n[작성한 문서「캠프 계획」]\n# 캠프 계획\n\n- 일시: 1월 8일" }];
  expect(editableDoc(turn(report, { input: { history } }))?.title).toBe("캠프 계획");
  expect(delegableKind(turn("결석계 써 줘"))).toBe("");
});

describe("준 말만으로 답이 되는 일(findTalk)", () => {
  const after = (content) => ({ input: { history: [{ role: "user", content: "예산표 만들어 줘" }, { role: "assistant", content }] } });
  test.each([
    ["답장", turn('학부모한테 이런 문자가 왔어. 답장 써 줘. "우리 애만 발표를 안 시키신다고 하네요."')],
    ["토론 질문", turn("소나기로 중2 수업하는데 토론하기 좋은 질문 5개만 뽑아 줘.")],
    ["앞 답 고치기", turn("너무 딱딱해. 좀 더 부드럽게, 짧게.", after("안녕하세요. 순서대로 하고 있습니다."))],
    ["날짜가 든 답장을 고치기", turn("좀 더 짧게.", { input: { history: [{ role: "user", content: "다음 주 화요일 차례라고 학부모 문자에 답장 써 줘" }, { role: "assistant", content: "안녕하세요." }] } })],
    ["앞 문서를 두고 묻기", turn("어디서 줄이면 좋을까?", after("합계 2,257,000원입니다."))],
  ])("맡는다: %s", (_name, prepared) => expect(findTalk({ prepared })).toEqual({ files: [], talk: true }));

  test.each([
    ["앞 물음에 대답한 말", turn("네 그렇게 해 줘", after("이대로 개설할까요?"))],
    ["대화 없이 묻기만 한 말", turn("결재선은 어디서 정해?")],
    ["첨부가 있는 말", turn("답장 써 줘", { input: attached })],
    ["평가 자료를 찾아야 하는 말", turn("우리 반 평가 어디까지 됐는지 알려 줘")],
    ["영어", turn("Write a reply to this parent")],
    ["「진행」 턴", turn("답장 써 줘", { input: { writeTurn: true } })],
  ])("맡지 않는다: %s", (_name, prepared) => expect(findTalk({ prepared })).toBeNull());

  test("수를 다 적어 준 상담 부탁은 「발표」·「보고서」라는 말이 있어도 맡는다", () => {
    const prepared = turn("모둠 발표가 18점, 보고서가 12점이야. 발표는 다섯 명 모두 15점, 보고서는 각자 채점해서 하린이 11점, 다른 애들은 6, 7점. 하면 안 되는 말이 뭔지 정리해 줘.");
    expect(findTalk({ prepared })).toBeNull();
    expect(findTalk({ prepared, given: true })).toEqual({ files: [], talk: true });
  });

  test("셈 스킬의 지시문에 말로 답하는 법을 더해 부른다", async () => {
    const { seen, complete } = says("<<<ANSWER>>>\n어머님, 많이 속상하셨겠습니다.");
    const out = await workOnData({ prepared: turn("답장 써 줘"), complete, data: { files: [], talk: true } });
    expect(out.text).toBe("어머님, 많이 속상하셨겠습니다.");
    expect(seen[0].system).toContain("[이번 부탁]");
  });
});

test("칸이 밀린 표는 한 번 다시 받고, 답 끝에 끊긴 꼬리표는 지운다", async () => {
  const head = "<<<ANSWER>>>\n| 이름 | 점수 | 등급 |\n|---|---|---|\n";
  const { seen, complete } = says(`${head}| 가온 | 78 |`, `${head}| 가온 | 78 | C |\n</`);
  const out = await workOnData({ prepared: turn("등급 매겨 줘", { input: attached }), complete, data: { files: [file] } });
  expect(seen[1].messages.at(-1).content).toContain("「가온」");
  expect(out.text.endsWith("| C |")).toBe(true);
});

test("문서라고 하지 않았는데 문서 이름을 붙이면 답을 그대로 보인다", async () => {
  const say = `나루는 2교시뿐이라 먼저 넣었습니다. ${"까닭을 차례로 적습니다. ".repeat(30)}`;
  const write = jest.fn(async () => ({ text: "문서를 썼습니다.", draft: { kind: "document", title: "감독 배정", content: "표" }, usage: null }));
  const go = (message) => workOnData({ prepared: turn(message, { input: attached }), complete: says(`<<<ANSWER>>>\n${say}\n<<<DOC>>> 감독 배정`).complete, data: { files: [file] }, write });
  expect((await go("감독 배정해 줘")).text).toContain("나루는 2교시뿐");
  expect(write).not.toHaveBeenCalled();
  expect((await go("감독 배정해서 문서로 만들어 줘")).draft.title).toBe("감독 배정");
});

test("교사가 정해 준 번호와 다른 번호가 나온 답은 그 번호로 다시 받는다", async () => {
  const { seen, complete } = says("<<<ANSWER>>>\n자물쇠 번호는 5183입니다.", "<<<ANSWER>>>\n자물쇠 번호는 5184입니다.", "<<<ANSWER>>>\n자물쇠 번호는 5186입니다.");
  const out = await workOnData({ prepared: turn("퀴즈 넉 장을 풀면 번호가 5186이 되게 해 줘"), complete, data: { files: [], talk: true } });
  expect(seen[1].messages.at(-1).content).toContain("5186, 대신 적힌 값: 5183");
  expect(out.text).toBe("자물쇠 번호는 5186입니다.");
  // 셈해서 나온 수, 자릿수가 다른 수, 준 값도 함께 있는 답은 되돌리지 않는다
  expect(missedTargets("남는 돈은 3200원", "예산 5000원, 쓴 돈 1800원", [])).toEqual([]);
  expect(missedTargets("모두 12000원", "한 명에 1500원", [12000])).toEqual([]);
  expect(missedTargets("5186과 5183", "5186이 되게", [5183])).toEqual([]);
});

test("답 뒤에 표지를 한 번 더 쓰고 이어 적은 글을 버리지 않는다(활동지 뒤의 교사용 정답)", () => {
  const teacher = "## 교사용 정답\n1번 하얀 공책. 2번 여섯 번. 막히면 「무엇처럼 보여?」라고 물어 주세요. 3번은 두 가지를 모두 찾으면 됩니다.";
  const two = readData(`<<<ANSWER>>>\n## 활동지\n1번 문제\n\n---\n<<<ANSWER>>>\n${teacher}`);
  expect(two.say).toBe(`## 활동지\n1번 문제\n\n---\n\n${teacher}`);
  expect(readData(`<<<ANSWER>>>\n## 활동지\n1번 문제\n<<<TEACHER>>>\n${teacher}`).say).toContain("교사용 정답");
  // 같은 답을 처음부터 다시 쓴 것은 한 번만 보인다
  expect(readData(`<<<ANSWER>>>\n${teacher}\n<<<ANSWER>>>\n${teacher}`).say).toBe(teacher);
});

describe("학생 이름이 있어야 하는 일은 명단을 읽어서 한다(2027-01-01: 첨부가 없다며 팀을 짜지 않음)", () => {
  const list = { file: { name: "학생 명단.csv", text: "이름,학년,반\n가온,2,1\n나루,2,2" }, note: "지금 학기에 등록된 학교 학생입니다.", tool: "search_school_users" };
  const ask = turn("2학년 1반 2반 전원으로 2팀 짜 줘. 1월 4일 3교시야");

  test("명단이 파일로 더해져 코드가 읽는다", async () => {
    const { seen, complete } = says("<<<STUDENTS>>>\n2", "<<<CODE>>>\nconsole.log(FILES[0].name, FILES[0].text.split('\\n').length - 1)", "<<<ANSWER>>>\n1팀 가온, 2팀 나루입니다.");
    const listStudents = jest.fn(async () => list);
    const out = await workOnData({ prepared: ask, complete, data: { files: [] }, listStudents });
    expect(listStudents.mock.calls[0][0].grade).toBe("2");
    expect(seen[1].messages.at(-1).content).toContain("나루,2,2");
    expect(seen[2].messages.at(-1).content).toContain("학생 명단.csv 2");
    expect([out.text, out.toolNames]).toEqual(["1팀 가온, 2팀 나루입니다.", ["search_school_users", "run_code"]]);
  });

  test("읽지 못하면 까닭을 주고 답하게 하며, 두 번 읽지 않는다", async () => {
    const { seen, complete } = says("<<<STUDENTS>>>", "<<<ANSWER>>>\n맡은 학생이 없어 이름을 읽지 못했습니다.");
    const out = await workOnData({ prepared: ask, complete, data: { files: [] }, listStudents: async () => ({ miss: "맡은 학생 없음." }) });
    expect(seen[1].messages.at(-1).content).toContain("맡은 학생 없음.");
    expect(out.text).toContain("읽지 못했습니다");
    const again = await workOnData({ prepared: ask, complete: says("<<<STUDENTS>>>", "<<<STUDENTS>>>").complete, data: { files: [] }, listStudents: async () => list });
    expect(again.text).toBeUndefined();
  });

  test("관리자는 학교 학생을, 다른 교사는 맡은 학생만 읽는다", async () => {
    const run = jest.fn(async (tool) => (tool.name === "search_school_users" ? { total: 3, users: [{ name: "가온", grade: "2", group: "1" }] } : { total: 1, students: [{ name: "나루", grade: "1", group: "2" }] }));
    const school = { _id: "s1" };
    const manager = await readStudentList({ ctx: { school, user: { auth: "admin" } }, grade: "2", run });
    expect([manager.tool, manager.file.text]).toEqual(["search_school_users", "이름,학년,반\n가온,2,1"]);
    expect(manager.note).toContain("3명 가운데 앞 1명만");
    expect(run.mock.calls[0][2]).toMatchObject({ seasonRole: "student", grade: "2" });
    const teacher = await readStudentList({ ctx: { school, user: { auth: "member", schools: [] } }, grade: "2", run });
    expect([teacher.tool, teacher.file.text]).toEqual(["get_my_students", "이름,학년,반\n나루,1,2"]);
    expect(teacher.note).toContain("맡은 학생");
  });
});

test("답에 쓴 칸이 글자 수 한도를 넘으면 한 번 다시 쓰고, 그래도 넘으면 밝힌다", async () => {
  const ask = turn("신청 사유(공백 포함 50자 이내)랑 예산표. 책 3권 9,000원, 공책 4권 2,000원, 간식 2번 30,000원");
  const answer = (size) => `<<<ANSWER>>>\n### 신청 사유 (40자)\n${"가".repeat(size)}`;
  const { seen, complete } = says(answer(60), answer(55));
  const out = await workOnData({ prepared: ask, complete, data: { files: [] } });
  expect(seen[1].messages.at(-1).content).toContain("「신청 사유」 칸의 글은 60자로 한도 50자를 넘습니다");
  expect(out.text).toContain("### 신청 사유 (55자)");
  expect(out.text).toContain("「신청 사유」 칸은 55자로, 말씀하신 50자를 넘습니다");
});

test("구글 드라이브에 둔 파일을 읽어야 하는 일은 첨부가 없다고 답하지 말고 넘기라고 알린다", async () => {
  const { seen, complete } = says("<<<PASS>>>");
  const out = await workOnData({ prepared: turn("구글 드라이브에서 고른 학사일정(2027) 파일을 읽고 3월 일정을 세 줄로 요약해 줘"), complete, data: { files: [] } });
  expect(out.why).toBe("pass");
  expect(seen[0].system).toContain("교사가 구글 캘린더나 구글 드라이브에 둔 일정과 파일을 읽어야 하는 일");
});
