/**
 * normalizeAlterSetup — 설정 카드 요약 입력 정리 (허용 목록·길이·크기·개인정보)
 */
const mockWarn = jest.fn();

jest.mock("../../src/log/logger.js", () => ({
  logger: {
    warn: (...args) => mockWarn(...args),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

import {
  ALTER_PREP_SKILL_KINDS,
  ALTER_SETUP_OPTION_KEYS,
  ALTER_SETUP_OPTION_VALUES,
  isAlterPrepSkill,
  normalizeAlterSetup,
  toLogValue,
} from "../../src/services/alterSetup.js";

const OID = "6575a1b2c3d4e5f6a7b8c9d0";

const validSetup = () => ({
  skill: "evaluation-draft",
  prepKind: "evaluation",
  title: "평가 초안",
  parts: ["항목 3", "학생 8", "빈 칸만"],
  options: [
    { key: "targetFields", label: "작성 항목", value: "성취도, 총평, 태도" },
    { key: "scope", label: "범위", value: "미작성 행만" },
    { key: "studentCount", label: "학생", value: "8" },
  ],
  guidelineIds: [OID],
});

const run = (raw, skill = "evaluation-draft") =>
  normalizeAlterSetup(raw, { skill });

describe("normalizeAlterSetup", () => {
  beforeEach(() => {
    mockWarn.mockReset();
  });

  test("보내지 않은 setup(null/undefined)은 null이고 로그가 없다", () => {
    expect(run(null)).toBeNull();
    expect(run(undefined)).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  test.each([["문자열"], [42], [true], [[validSetup()]]])(
    "객체가 아니면 null + 경고 로그 (%p)",
    (raw) => {
      expect(run(raw)).toBeNull();
      expect(mockWarn).toHaveBeenCalledWith(
        expect.stringContaining("alter setup dropped"),
      );
    },
  );

  test("chat 등 설정 카드가 없는 스킬이면 null", () => {
    expect(run({ ...validSetup(), skill: "chat" }, "chat")).toBeNull();
    expect(normalizeAlterSetup(validSetup(), {})).toBeNull();
    expect(normalizeAlterSetup(validSetup())).toBeNull();
  });

  test("raw.skill이 실행 skill과 다르면 null", () => {
    expect(run(validSetup(), "archive-draft")).toBeNull();
  });

  test("prepKind가 허용 목록 밖이거나 스킬과 짝이 맞지 않으면 null", () => {
    expect(run({ ...validSetup(), prepKind: "unknown" })).toBeNull();
    expect(run({ ...validSetup(), prepKind: "search" })).toBeNull();
    expect(run({ ...validSetup(), prepKind: undefined })).toBeNull();
  });

  test("모든 설정 카드 스킬이 자기 prepKind와 짝을 이룬다", () => {
    Object.entries(ALTER_PREP_SKILL_KINDS).forEach(([skill, prepKind]) => {
      expect(isAlterPrepSkill(skill)).toBe(true);
      expect(run({ skill, prepKind }, skill)).toEqual({
        skill,
        prepKind,
        title: "",
        parts: [],
        options: [],
        guidelineIds: [],
      });
    });
    expect(Object.keys(ALTER_PREP_SKILL_KINDS)).toHaveLength(14);
    expect(isAlterPrepSkill("chat")).toBe(false);
    expect(isAlterPrepSkill("toString")).toBe(false);
  });

  test("title 40자, parts 각 40자·최대 8개·문자열만", () => {
    const out = run({
      ...validSetup(),
      title: `  ${"가".repeat(60)}  `,
      parts: [
        "x".repeat(50),
        123,
        null,
        { a: 1 },
        "   ",
        ...Array.from({ length: 10 }, (_, i) => `p${i}`),
      ],
    });
    expect(out.title).toBe("가".repeat(40));
    expect(out.parts).toHaveLength(8);
    expect(out.parts[0]).toBe("x".repeat(40));
    expect(out.parts.slice(1)).toEqual([
      "p0",
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
      "p6",
    ]);
  });

  test("허용 목록 밖 option key는 버리고, 12개 제한·label 30자·value 80자", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      key: "targetFields",
      label: "l".repeat(40),
      value: `${i}`.padEnd(100, "v"),
    }));
    const out = run({
      ...validSetup(),
      options: [
        { key: "hackKey", label: "x", value: "y" },
        "scope",
        null,
        ...many,
      ],
    });
    expect(out.options).toHaveLength(12);
    out.options.forEach((o) => {
      expect(o.key).toBe("targetFields");
      expect(o.label).toHaveLength(30);
      expect(o.value).toHaveLength(80);
    });
    expect(out.options.some((o) => o.key === "hackKey")).toBe(false);
  });

  test("option의 객체 값은 빈 문자열, 숫자·불리언은 문자열로", () => {
    const out = run({
      ...validSetup(),
      options: [
        { key: "targetFields", label: { x: 1 }, value: ["a"] },
        { key: "contextFields", label: "참고", value: true },
        { key: "studentCount", label: "학생", value: 8 },
      ],
    });
    expect(out.options).toEqual([
      { key: "targetFields", label: "", value: "" },
      { key: "contextFields", label: "참고", value: "true" },
      { key: "studentCount", label: "학생", value: "8" },
    ]);
  });

  test("선택지형 키는 프론트가 보내는 표시값만 통과한다", () => {
    const allowed = [
      { key: "seasonScope", value: "활성 학기 전부" },
      { key: "writeMode", value: "학생별 차별 작성" },
      { key: "scope", value: "미작성 행만" },
      { key: "fillEmptyOnly", value: "아니요 · 덮어쓰기 가능" },
      { key: "docType", value: "회의록" },
      { key: "formType", value: "시간표" },
    ];
    allowed.forEach((o) => {
      expect(ALTER_SETUP_OPTION_VALUES[o.key]).toContain(o.value);
    });
    const out = run({
      ...validSetup(),
      options: allowed.map((o) => ({ ...o, label: "자유 라벨" })),
    });
    expect(out.options.map((o) => o.key)).toEqual(allowed.map((o) => o.key));
  });

  test.each([
    ["seasonScope", "모든 학기"],
    ["writeMode", "김철수에게만"],
    ["scope", "김철수"],
    ["fillEmptyOnly", "true"],
    ["docType", "manual"],
    ["formType", "other"],
  ])(
    "선택지형 키 %s 의 허용 밖 값(%p)이면 그 option만 버린다",
    (key, value) => {
      const out = run({
        ...validSetup(),
        options: [
          { key, label: "라벨", value },
          { key: "scope", label: "범위", value: "전체" },
        ],
      });
      expect(out).not.toBeNull();
      expect(out.options).toEqual([
        { key: "scope", label: "범위", value: "전체" },
      ]);
    },
  );

  test("선택지형 값은 앞뒤 공백을 지운 뒤 비교하고, label은 자유 문구(30자)", () => {
    const out = run({
      ...validSetup(),
      options: [{ key: "scope", label: "라".repeat(40), value: "  전체  " }],
    });
    expect(out.options).toEqual([
      { key: "scope", label: "라".repeat(30), value: "전체" },
    ]);
  });

  test("로그에 남기는 skill 값은 40자·공백 정리, 문자열화 실패도 안전", () => {
    const longSkill = `evil\nskill${"x".repeat(100)}`;
    expect(normalizeAlterSetup(validSetup(), { skill: longSkill })).toBeNull();
    const msg = mockWarn.mock.calls[0][0];
    expect(msg).not.toContain("\n");
    expect(msg).toContain("evil skill");
    expect(msg.length).toBeLessThan(120);
    expect(toLogValue({ toString: "x" })).toBe("[unprintable]");
    expect(toLogValue("a\tb")).toBe("a b");
    expect(
      normalizeAlterSetup(validSetup(), { skill: { toString: "x" } }),
    ).toBeNull();
  });

  test("개수 키(studentCount 등)는 숫자 문자열만 허용 — 이름이 들어오면 버린다", () => {
    const out = run({
      ...validSetup(),
      options: [
        { key: "studentCount", label: "학생", value: "김철수, 이영희" },
        { key: "guidelineCount", label: "지침", value: "2" },
      ],
    });
    expect(out.options).toEqual([
      { key: "guidelineCount", label: "지침", value: "2" },
    ]);
  });

  test("guidelineIds는 ObjectId 형식만, 30개 제한", () => {
    const ids = Array.from(
      { length: 35 },
      (_, i) => `6575a1b2c3d4e5f6a7b8${String(i).padStart(4, "0")}`,
    );
    const out = run({
      ...validSetup(),
      guidelineIds: ["bad", 123, null, `${OID}0`, ...ids],
    });
    expect(out.guidelineIds).toHaveLength(30);
    expect(out.guidelineIds[0]).toBe(ids[0]);
    out.guidelineIds.forEach((id) => expect(id).toMatch(/^[0-9a-f]{24}$/));
  });

  test("4KB를 넘으면 options를 비운 결과를 돌려준다", () => {
    const options = Array.from({ length: 12 }, () => ({
      key: "targetFields",
      label: "가".repeat(30),
      value: "나".repeat(80),
    }));
    const out = run({ ...validSetup(), options });
    expect(out).not.toBeNull();
    expect(out.options).toEqual([]);
    expect(out.title).toBe("평가 초안");
    expect(Buffer.byteLength(JSON.stringify(out), "utf8")).toBeLessThanOrEqual(
      4096,
    );
    expect(mockWarn).toHaveBeenCalled();
  });

  test("학생 이름·id 같은 임의 키는 결과에 없다", () => {
    const out = run({
      ...validSetup(),
      studentNames: ["김철수"],
      studentIds: [OID],
      students: [{ _id: OID, name: "김철수" }],
    });
    expect(Object.keys(out).sort()).toEqual(
      ["guidelineIds", "options", "parts", "prepKind", "skill", "title"].sort(),
    );
    expect(JSON.stringify(out)).not.toContain("김철수");
  });

  test("정상 입력은 그대로 통과한다", () => {
    expect(run(validSetup())).toEqual(validSetup());
    expect(mockWarn).not.toHaveBeenCalled();
  });

  test("option 허용 키 목록이 계획과 같다", () => {
    expect([...ALTER_SETUP_OPTION_KEYS].sort()).toEqual(
      [
        "seasonScope",
        "writeMode",
        "docType",
        "formType",
        "scope",
        "fillEmptyOnly",
        "targetFields",
        "contextFields",
        "targetFieldCount",
        "studentCount",
        "guidelineCount",
        "learningCount",
        "deckMode",
        "deckMood",
        "deckPictures",
        "sheetPlace",
        "imageStyle",
        "imageRatio",
        "imageUse",
        "look",
        "shape",
        "basis",
        "mustHave",
      ].sort(),
    );
  });

  test("이미지 스킬의 그림체·비율·쓸 곳은 아는 이름만 남는다", () => {
    const options = [
      { key: "imageStyle", label: "그림체", value: "삽화" },
      { key: "imageRatio", label: "비율", value: "가로" },
      { key: "imageUse", label: "쓸 곳", value: "학생 이름" },
    ];
    const setup = normalizeAlterSetup({ skill: "image-draft", prepKind: "image", title: "이미지", options }, { skill: "image-draft" });
    expect(setup.options.map((one) => one.value)).toEqual(["삽화", "가로"]);
  });
});
