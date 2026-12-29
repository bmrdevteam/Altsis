import { rolePair, roleAsk } from "../defs/findSettings.tool.js";

const rows = [
  { id: "season.enrollment.teacher", label: "수강신청 권한(교사)", target: "2026 2학기", current: "닫힘" },
  { id: "season.enrollment.student", label: "수강신청 권한(학생)", target: "2026 2학기", current: "열림" },
];

describe("교사·학생 권한 되묻기", () => {
  test("같은 설정의 교사·학생 행을 한 쌍으로 묶는다", () => {
    const pair = rolePair(rows);
    expect(pair.base).toBe("수강신청 권한");
    expect(pair.teacher.current).toBe("닫힘");
    expect(pair.student.current).toBe("열림");
  });

  test("한쪽만 있거나 지금 값을 못 읽었으면 묻지 않는다", () => {
    expect(rolePair([rows[0]])).toBeNull();
    expect(rolePair([rows[0], { ...rows[1], current: undefined }])).toBeNull();
  });

  test("카드는 두 쪽의 지금 값과 셋의 선택지를 보인다", () => {
    const ask = roleAsk(rolePair(rows));
    expect(ask.question).toBe("교사·학생 중 누구의 수강신청 권한인가요?");
    expect(ask.facts).toBe("지금(2026 2학기): 교사 닫힘, 학생 열림");
    expect(ask.options.map((o) => o.label)).toEqual(["교사", "학생", "둘 다"]);
  });
});

describe("학기 권한에 학년·사람을 함께 말하면 권한 예외로(admin-tools r1 pe-grade-only)", () => {
  const regs = [
    { role: "student", userName: "강하늘", grade: "1" },
    { role: "student", userName: "도별", grade: "2학년" },
    { role: "teacher", userName: "구선생" },
  ];

  test("이 학기 학년 이름과 등록된 사람 이름만 찾는다", async () => {
    const { namedSeasonPart } = await import("../lib/seasonPart.js");
    expect(namedSeasonPart(regs, "이번 학기 수강신청은 1학년만 할 수 있게 해 줘")).toEqual({ grades: ["1학년"], people: [] });
    expect(namedSeasonPart(regs, "도별 학생만 수강신청 열어 줘")).toEqual({ grades: [], people: ["도별"] });
    expect(namedSeasonPart(regs, "2026 2학기 수강신청 열어 줘")).toEqual({ grades: [], people: [] });
    expect(namedSeasonPart(regs, "3학년만 열어 줘")).toEqual({ grades: [], people: [] });
  });

  test("말했으면 권한 예외 도구를 가리키는 줄, 아니면 빈 글", async () => {
    const { seasonPartLine } = await import("../lib/seasonPart.js");
    const ctx = { deps: { loadSeasonRegistrations: async () => regs } };
    expect(await seasonPartLine(ctx, "s1", "수강신청은 1학년만")).toContain("manage_permission_exceptions");
    expect(await seasonPartLine(ctx, "s1", "학생 수강신청 열어 줘")).toBe("");
    expect(await seasonPartLine({ deps: { loadSeasonRegistrations: async () => { throw new Error("x"); } } }, "s1", "1학년만")).toBe("");
  });

  test("권한 예외 도구가 없으면 갈래를 바로 열고, 열 수 없으면 빈 글", async () => {
    const { readyExceptionTool } = await import("../lib/seasonPart.js");
    const loaded = [];
    const opened = [];
    const facts = {
      hasTool: (name) => loaded.includes(name),
      openWork: async (_ctx, family) => {
        opened.push(family);
        loaded.push("manage_permission_exceptions");
      },
    };
    expect(await readyExceptionTool({ turnFacts: facts })).toContain("바로 부르세요");
    expect(opened).toEqual(["adminSetup"]);
    expect(await readyExceptionTool({ turnFacts: facts })).toContain("바로 부르세요");
    expect(opened).toEqual(["adminSetup"]);
    expect(await readyExceptionTool({ turnFacts: { hasTool: () => false, openWork: null } })).toBe("");
    // 도구 하나만 열 수 있으면 갈래 대신 그 도구만 연다.
    const one = [];
    const single = { hasTool: (name) => one.includes(name), openWork: async () => { throw new Error("갈래를 열면 안 됨"); }, openTool: async (_ctx, name) => { one.push(name); return { ok: true, note: "" }; } };
    expect(await readyExceptionTool({ turnFacts: single })).toContain("바로 부르세요");
    expect(one).toEqual(["manage_permission_exceptions"]);
    expect(await readyExceptionTool({})).toBe("");
  });

  test("턴 앞 미리 읽기: 학기 권한 하나와 학년을 말했으면 예외 도구를 열고 바로 부르게(admin-tools r6)", async () => {
    const { seasonPartPreread } = await import("../lib/seasonPart.js");
    const { default: findSettings } = await import("../defs/findSettings.tool.js");
    expect(findSettings.preread).toBe(seasonPartPreread);
    const loaded = [];
    const opened = [];
    const turnFacts = {
      hasTool: (name) => loaded.includes(name),
      openWork: async (_ctx, family) => {
        opened.push(family);
        loaded.push("manage_permission_exceptions");
      },
    };
    const ctx = { seasonId: "s1", turnFacts, deps: { loadSeasonRegistrations: async () => regs } };
    const note = await seasonPartPreread(ctx, "이번 학기 수강신청은 1학년만 할 수 있게 해 줘");
    expect(note).toContain("「1학년」");
    expect(note).toContain("permission enrollment");
    expect(opened).toEqual(["adminSetup"]);
    // 학년·사람이 없거나, 학기 권한을 말하지 않았거나, 학기를 모르면 읽지도 열지도 않는다.
    let reads = 0;
    const counting = { ...ctx, deps: { loadSeasonRegistrations: async () => { reads += 1; return regs; } } };
    expect(await seasonPartPreread(counting, "학생 수강신청 열어 줘")).toBe("");
    expect(await seasonPartPreread(counting, "1학년 일정 보여 줘")).toBe("");
    expect(reads).toBe(1);
    expect(await seasonPartPreread({ ...ctx, seasonId: "" }, "수강신청은 1학년만")).toBe("");
    // 예외 도구를 열 수 없으면(교사 등) 아무 말도 하지 않는다.
    const closed = { ...ctx, turnFacts: { hasTool: () => false, openWork: null } };
    expect(await seasonPartPreread(closed, "수강신청은 1학년만")).toBe("");
  });
});
