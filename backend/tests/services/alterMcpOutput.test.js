/**
 * MCP 출력 경계(src/alter/mcp/output.js)와 그 경계를 지나는 실제 도구 결과.
 * 2026-12-19 Claude 앱 커넥터 실측에서 나온 다섯 가지 가운데 넷(메모 속 학생 이름, Alter용 지시 문장,
 * 상대 경로 링크, 도구 예외의 빈 오류)과 하루짜리 일정 읽기를 본다. 학교 자료 검색은 libraryRetrieval 시험에 있다.
 */
import { handleMcpMessage } from "../../src/alter/mcp/server.js";
import {
  NAME_MASK,
  absoluteUrl,
  nameMasker,
  shapeMcpOutput,
  withoutAnswerDirectives,
} from "../../src/alter/mcp/output.js";

const SITE = "https://next.example.org";
const call = (name, args) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
const teacherCtx = {
  academyId: "eval",
  user: { _id: "u1", auth: "member" },
  academy: { aiEnabled: true },
  school: { _id: "s1" },
  season: { _id: "season1" },
  seasonId: "season1",
  registration: { role: "teacher" },
};
const event = (title, start, end, extra = {}) => ({ _id: title, title, start: new Date(start), end: new Date(end), ...extra });

describe("학생 이름 가리기", () => {
  const mask = nameMasker(["홍길동", "김철수", "이슬", ""]);
  test("세 글자 이름은 조사가 붙어도 가린다", () => {
    expect(mask("1홍길동 2김철수는 상담")).toBe(`1${NAME_MASK} 2${NAME_MASK}는 상담`);
  });
  test("두 글자 이름은 다른 낱말 안에서는 두고 따로 쓰였을 때만 가린다", () => {
    expect(mask("이슬비 오는 날")).toBe("이슬비 오는 날");
    expect(mask("면담: 이슬")).toBe(`면담: ${NAME_MASK}`);
  });
  test("이름이 없으면 글을 그대로 둔다", () => {
    expect(nameMasker([])("홍길동")).toBe("홍길동");
  });
});

describe("Alter 채팅용 지시 문장 빼기", () => {
  test("실측에서 나온 지시 문장을 뺀다", () => {
    expect(
      withoutAnswerDirectives(
        "보드에 이 일에 맞는 양식이 없습니다. 사용자가 직접 내는 요청이 아니므로 양식·보드 이야기는 답과 답장 초안에 넣지 말고, 규정에 적힌 절차만 말하세요."
      )
    ).toBe("보드에 이 일에 맞는 양식이 없습니다.");
    expect(withoutAnswerDirectives("일정 3건(개인 2, 학교 1). 날짜별로 보일 때는 byDay를 그대로 따르세요(여러 날 일정은 날마다 다시 적혀 있음)")).toBe(
      "일정 3건(개인 2, 학교 1)."
    );
    expect(withoutAnswerDirectives("이번 학기 수업은 0개입니다. 내 수업을 물었으면 없다고 답하세요.")).toBe("이번 학기 수업은 0개입니다.");
  });
  test("자료 문장은 남긴다", () => {
    expect(withoutAnswerDirectives("요청에 나온 교시(코드로 맞춤): 월 3교시. 이 교시 값을 그대로 쓰세요.")).toBe("요청에 나온 교시(코드로 맞춤): 월 3교시.");
  });
  test("Alter에게만 주는 답 쓰는 법은 도구가 answerGuide에 따로 둔다", async () => {
    const { goalProgressText } = await import("../../src/alter/tools/lib/goalProgress.js");
    const out = goalProgressText({});
    expect(out.summary).not.toContain("Alter");
    expect(out.answerGuide).toContain("Alter가 볼 수 없습니다");
  });
  test("줄바꿈은 지킨다", () => {
    expect(withoutAnswerDirectives("첫 줄입니다.\n둘째 줄입니다. 이 값으로 답하세요.")).toBe("첫 줄입니다.\n둘째 줄입니다.");
  });
});

describe("화면 링크 주소", () => {
  test("상대 경로에 사이트 주소를 붙인다", () => {
    expect(absoluteUrl("/admin/schools/s1#대시보드", `${SITE}/`)).toBe(`${SITE}/admin/schools/s1#대시보드`);
    expect(absoluteUrl("//evil.example/x", SITE)).toBeNull();
    expect(absoluteUrl("https://a.example/x", SITE)).toBeNull();
    expect(absoluteUrl("/x", "")).toBeNull();
  });
});

describe("shapeMcpOutput", () => {
  test("개인 메모를 지우고, 지시 문장을 빼고, 이름을 가리고, 링크를 주소로 바꾼다", () => {
    const out = shapeMcpOutput(
      {
        summary: "일정 1건. byDay를 그대로 따르세요.",
        events: [{ title: "홍길동 상담", memo: "1홍길동 2김철수" }],
        links: [{ kind: "page", title: "대시보드", path: "/admin/schools/s1" }],
        followUp: "다음 도구",
      },
      { drop: ["followUp"], maskName: nameMasker(["홍길동", "김철수"]), siteUrl: SITE }
    );
    expect(out).toEqual({
      summary: "일정 1건.",
      events: [{ title: `${NAME_MASK} 상담` }],
      links: [{ kind: "page", title: "대시보드", url: `${SITE}/admin/schools/s1` }],
    });
  });
  test("제목 같은 자료 칸의 글은 지시처럼 보여도 그대로 둔다", () => {
    expect(shapeMcpOutput({ events: [{ title: "건강하세요" }] })).toEqual({ events: [{ title: "건강하세요" }] });
  });
});

describe("MCP로 부른 내 일정", () => {
  const options = (listPersonalEvents) => ({
    loadContext: async () => ({
      ...teacherCtx,
      listPersonalEvents,
      listSchoolEvents: async () => [event("기말고사", "2026-12-17T15:00:00Z", "2026-12-19T15:00:00Z", { isAllDay: true })],
    }),
    loadStudentNames: async () => ["홍길동", "김철수"],
    siteUrl: SITE,
  });

  test("하루(시작일=끝일)도 읽고, 메모와 학생 이름은 나가지 않는다", async () => {
    const reply = await handleMcpMessage(
      call("get_my_calendar", { start: "2026-12-19", end: "2026-12-19" }),
      options(async () => [
        event("어드바이저 미팅", "2026-12-19T00:30:00Z", "2026-12-19T01:35:00Z", { description: "1홍길동 2김철수" }),
        event("홍길동 상담", "2026-12-19T05:00:00Z", "2026-12-19T05:30:00Z"),
      ])
    );
    const result = reply.result;
    expect(result.isError).toBe(false);
    expect(result.structuredContent.count).toBe(3);
    const text = result.content[0].text;
    expect(text).not.toMatch(/홍길동|김철수/);
    expect(text).not.toContain("memo");
    expect(text).not.toMatch(/세요|Alter/);
    expect(result.structuredContent.events.map((item) => item.title)).toContain(`${NAME_MASK} 상담`);
  });

  test("도구가 예외를 던져도 빈 오류가 아니라 무엇을 못 했는지 돌려준다", async () => {
    const seen = [];
    const reply = await handleMcpMessage(call("get_my_calendar", { start: "2026-12-19", end: "2026-12-19" }), {
      loadContext: async () => ({
        ...teacherCtx,
        listPersonalEvents: async () => {
          throw new Error("boom");
        },
        listSchoolEvents: async () => [],
      }),
      onToolError: (tool) => seen.push(tool.name),
    });
    const result = reply.result;
    expect(result.isError).toBe(true);
    expect(result.structuredContent.summary).toMatch(/일정/);
    expect(String(result.structuredContent.error || "").length).toBeGreaterThan(0);
  });

  test("도구 밖으로 예외가 나와도 isError 결과로 돌려주고 기록한다", async () => {
    const seen = [];
    const reply = await handleMcpMessage(call("get_my_goals", {}), {
      loadContext: async () => ({
        ...teacherCtx,
        deps: {
          loadGoals: async () => {
            throw Object.assign(new Error("db down"), { status: 500 });
          },
        },
      }),
      onToolError: (tool) => seen.push(tool.name),
    });
    expect(reply.result.isError).toBe(true);
    expect(reply.result.structuredContent.error).toMatch(/^내 목표 진행을 읽지 못했습니다: .+/);
    expect(seen).toEqual(["get_my_goals"]);
  });
});
