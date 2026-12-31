import { wrapToolResult } from "../../core/safety.js";
import { SCRIPTED_AGENT_API_KEY, scriptedAgentGenerate } from "../scripted.js";
import { withTurnData } from "../../core/untrusted.js";
import { STUDENT_GUIDELINE } from "../../core/studentMode.js";
import {
  scriptedCapabilityTurn,
  scriptedDirectMessageTurn,
  scriptedToolCommandTurn,
  STUDENT_NO_WEB_IMAGE,
} from "../scriptedDemo.js";

const AGENT_PROMPT = "당신은 Altsis Alter의 에이전트입니다.";

const TOOLS = [
  {
    name: "get_my_students",
    description: "내가 담임인 학생의 이름·학년·반. 연락처는 읽지 않습니다.",
    parameters: {
      type: "object",
      properties: {
        scope: { type: "string", enum: ["homeroom", "courses", "all"] },
        limit: { type: "integer" },
      },
    },
  },
  {
    name: "create_reminder",
    description: "리마인더를 추가합니다.",
    parameters: {
      type: "object",
      properties: { title: { type: "string" }, date: { type: "string" }, memo: { type: "string" } },
      required: ["title", "date"],
    },
  },
  { name: "send_direct_message", description: "1:1 메시지를 보냅니다.", parameters: { type: "object" } },
];

const command = (userText, extra = {}) =>
  scriptedToolCommandTurn({ native: true, tools: TOOLS, userText, messages: [], ...extra });

const resultRow = (name, payload) => ({ role: "tool", name, content: wrapToolResult(name, payload) });

describe("scripted demo: 도구 명령", () => {
  test("명령이 아닌 글은 건드리지 않는다", () => {
    expect(command("이번 주 할 일 알려 줘")).toBeNull();
    expect(command("도구함 정리해 줘")).toBeNull();
    expect(command("새 도구 get_my_students")).toBeNull();
  });

  test("목록은 지금 받은 도구만, 인자 형식과 함께 보여 준다", () => {
    for (const text of ["도구", "도구 목록", "/tool"]) {
      const turn = command(text);
      expect(turn.toolCalls).toEqual([]);
      expect(turn.text).toContain("도구 3개");
      expect(turn.text).toContain("`get_my_students` 내가 담임인 학생의 이름·학년·반.");
      expect(turn.text).toContain('`{ "scope"?: "homeroom" | "courses" | "all", "limit"?: integer }`');
      expect(turn.text).toContain('`{ "title": string, "date": string, "memo"?: string }`');
    }
    expect(command("도구 목록", { tools: [] }).text).toBe("지금은 쓸 수 있는 도구가 없습니다.");
  });

  test("받지 않은 도구는 부르지 않는다", () => {
    const turn = command('도구 get_student_records {"student":"이학생"}');
    expect(turn.toolCalls).toEqual([]);
    expect(turn.text).toContain("`get_student_records` 도구는 지금 쓸 수 없습니다.");
  });

  test("이름이나 인자를 잘못 적으면 부르지 않고 적는 법을 알려 준다", () => {
    expect(command("도구 학생 목록").text).toContain("도구 이름을 영문으로");
    for (const text of ["도구 get_my_students {scope:homeroom}", "도구 get_my_students [1]", '도구 get_my_students "all"']) {
      const turn = command(text);
      expect(turn.toolCalls).toEqual([]);
      expect(turn.text).toContain("인자는 JSON 객체로");
    }
  });

  test("도구를 적은 인자 그대로 한 번 부른다", () => {
    expect(command('  도구 get_my_students {"scope":"homeroom"}').toolCalls).toEqual([
      { id: "scripted-call-get_my_students", name: "get_my_students", arguments: { scope: "homeroom" } },
    ]);
    expect(command("도구 get_my_students").toolCalls[0].arguments).toEqual({});
  });

  test("도구 설명만 받는 모델(펜스)에는 펜스로 부른다", () => {
    const turn = scriptedToolCommandTurn({
      native: false,
      tools: TOOLS,
      userText: '도구 get_my_students {"scope":"all"}',
      messages: [],
    });
    expect(turn.toolCalls).toBeUndefined();
    expect(turn.text).toBe(
      ["```alter", '{"type":"tool","name":"get_my_students","arguments":{"scope":"all"}}', "```"].join("\n")
    );
  });

  test("화면 자료가 앞에 붙은 턴에서도 명령을 알아본다", async () => {
    const turn = await scriptedAgentGenerate({
      apiKey: SCRIPTED_AGENT_API_KEY,
      systemInstruction: AGENT_PROMPT,
      messages: [{ role: "user", content: withTurnData('도구 get_my_students {"scope":"homeroom"}', "## 현재 화면\n- 유형: 캘린더") }],
      tools: TOOLS,
    });
    expect(turn.toolCalls).toEqual([expect.objectContaining({ name: "get_my_students", arguments: { scope: "homeroom" } })]);
  });

  test("돌아온 결과를 그대로 보여 주고 다시 부르지 않는다", () => {
    const userText = '도구 get_my_students {"scope":"homeroom"}';
    const turn = command(userText, {
      messages: [
        { role: "user", content: userText },
        resultRow("get_my_students", { summary: "학생 3명", students: [{ name: "이학생" }] }),
      ],
    });
    expect(turn.toolCalls).toEqual([]);
    expect(turn.text).toContain("`get_my_students` 도구가 돌려준 내용입니다.");
    expect(turn.text).toContain(
      ['~~~json', "{", '  "summary": "학생 3명",', '  "students": [', "    {", '      "name": "이학생"', "    }", "  ]", "}", "~~~"].join("\n")
    );
    expect(turn.text).not.toContain("UNTRUSTED DATA");
  });

  test("인자가 틀려 도구가 거절하면 인자 형식을 덧붙인다", () => {
    const userText = '도구 create_reminder {"title":"회의"}';
    const turn = command(userText, {
      messages: [
        { role: "user", content: userText },
        resultRow("create_reminder", { summary: "Invalid input", error: "INVALID_INPUT" }),
      ],
    });
    expect(turn.text).toContain("일을 하지 않고 이유를 돌려주었습니다");
    expect(turn.text).toContain('인자 형식: `{ "title": string, "date": string, "memo"?: string }`');
  });

  test("앞선 차례의 결과는 이번 명령의 결과로 치지 않는다", () => {
    const turn = command("도구 get_my_students", {
      messages: [
        { role: "user", content: "도구 get_my_students" },
        resultRow("get_my_students", { summary: "학생 3명" }),
        { role: "assistant", content: "…" },
        { role: "user", content: "도구 get_my_students" },
      ],
    });
    expect(turn.toolCalls.map((call) => call.name)).toEqual(["get_my_students"]);
  });

  test("도구를 부를 수 없는 차례에는 부르지 못했다고 답한다", () => {
    const turn = command("도구 get_my_students", { toolChoice: "none" });
    expect(turn.toolCalls).toEqual([]);
    expect(turn.text).toContain("부르지 못했습니다");
  });

  test("긴 결과는 잘라서 보여 주고, 결과 속 물결표가 코드 블록을 닫지 못한다", () => {
    const userText = "도구 get_my_students";
    const long = command(userText, {
      messages: [{ role: "user", content: userText }, resultRow("get_my_students", { summary: "가".repeat(5000) })],
    });
    expect(long.text.length).toBeLessThan(3200);
    expect(long.text).toContain("\n…\n~~~");
    const tilde = command(userText, {
      messages: [{ role: "user", content: userText }, resultRow("get_my_students", { summary: "~~~~\n# 제목" })],
    });
    expect(tilde.text.match(/~{3,}/g)).toEqual(["~~~", "~~~"]);
  });
});

describe("scripted demo: 1:1 메시지 문장", () => {
  const ask = (userText, extra = {}) =>
    scriptedDirectMessageTurn({ native: true, tools: TOOLS, userText, messages: [], sawResult: false, ...extra });

  test("받는 사람과 글을 사용자가 적은 그대로 넘긴다", () => {
    expect(ask("박교사에게 메시지 보내 줘: 내일 회의 자료 부탁드립니다").toolCalls).toEqual([
      {
        id: "scripted-call-send_direct_message",
        name: "send_direct_message",
        arguments: { to: "박교사", message: "내일 회의 자료 부탁드립니다" },
      },
    ]);
    expect(ask("teacher2한테 쪽지 남겨줘：회의 3시").toolCalls[0].arguments).toEqual({
      to: "teacher2",
      message: "회의 3시",
    });
  });

  test("보낼 글이 없거나 메시지 요청이 아니면 건드리지 않는다", () => {
    expect(ask("박교사에게 메시지 보내 줘")).toBeNull();
    expect(ask("박교사에게 자료 보내 줘: 회의록")).toBeNull();
    expect(ask("이번 주 할 일 알려 줘")).toBeNull();
  });

  test("스위치가 꺼져 도구가 없으면 보내지 않고 꺼져 있다고 답한다", () => {
    const turn = ask("박교사에게 메시지 보내 줘: 안녕하세요", { tools: [TOOLS[0]] });
    expect(turn.toolCalls).toEqual([]);
    expect(turn.text).toContain("꺼져 있거나");
  });

  test("카드가 만들어지면 아직 보내지 않았다고 답하고, 거절되면 그 이유를 답한다", () => {
    const userText = "없는사람에게 메시지 보내 줘: 안녕하세요";
    const pending = ask(userText, {
      sawResult: true,
      messages: [
        { role: "user", content: userText },
        resultRow("send_direct_message", { summary: "…보냅니다. 아직 저장하지 않았습니다." }),
      ],
    });
    expect(pending.toolCalls).toEqual([]);
    expect(pending.text).toContain("아직 보내지 않았습니다");
    const refused = ask(userText, {
      sawResult: true,
      messages: [
        { role: "user", content: userText },
        resultRow("send_direct_message", { summary: "「없는사람」을(를) 찾지 못했습니다.", error: "NOT_FOUND" }),
      ],
    });
    expect(refused.text).toBe("「없는사람」을(를) 찾지 못했습니다.");
  });
});

describe("scripted demo: 에이전트 응답 안에서의 순서", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
  });

  const generate = (extra) =>
    scriptedAgentGenerate({
      apiKey: SCRIPTED_AGENT_API_KEY,
      systemInstruction: AGENT_PROMPT,
      messages: [{ role: "user", content: '도구 get_my_students {"scope":"homeroom"}' }],
      tools: TOOLS,
      ...extra,
    });

  test("도구 명령이 기본 할 일 응답보다 먼저다", async () => {
    process.env.NODE_ENV = "development";
    const turn = await generate();
    expect(turn.toolCalls.map((call) => call.name)).toEqual(["get_my_students"]);
  });

  test("정해 둔 계획이 있으면 계획을 따른다", async () => {
    process.env.NODE_ENV = "development";
    const turn = await generate({ scriptedPlan: [{ final: "계획대로 답합니다." }] });
    expect(turn.toolCalls).toEqual([]);
    expect(turn.text).toBe("계획대로 답합니다.");
  });

  test("운영에서는 가짜 키로 아무 답도 만들지 않는다", async () => {
    process.env.NODE_ENV = "production";
    expect(await generate()).toBeNull();
  });
});

describe("scripted demo: 학생 대화의 웹·이미지 문장", () => {
  test("학생에게는 소유자가 켤 수 있다고 하지 않고 쓸 수 없다고 답한다", () => {
    const student = scriptedCapabilityTurn({
      native: true,
      tools: [],
      userText: "오늘 서울 날씨를 웹에서 찾아 줘",
      systemInstruction: `학교 지침:\n${STUDENT_GUIDELINE}`,
    });
    expect(student.text).toBe(STUDENT_NO_WEB_IMAGE);
    const picture = scriptedCapabilityTurn({
      native: true,
      tools: [],
      userText: "간단한 막대 차트 그림을 만들어 줘",
      systemInstruction: STUDENT_GUIDELINE,
    });
    expect(picture.text).toBe(STUDENT_NO_WEB_IMAGE);
    const teacher = scriptedCapabilityTurn({ native: true, tools: [], userText: "오늘 서울 날씨를 웹에서 찾아 줘" });
    expect(teacher.text).toContain("아카데미 관리자가 「플랜」에서 켤 수 있습니다");
  });
});
