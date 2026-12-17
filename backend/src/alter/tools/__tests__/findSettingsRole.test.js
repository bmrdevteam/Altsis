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
    expect(await readyExceptionTool({})).toBe("");
  });
});
