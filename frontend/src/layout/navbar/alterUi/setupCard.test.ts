import type { PrepKind } from "./draftUi";
import {
  PREP_KIND_SKILL,
  SETUP_CARD_TITLE,
  SETUP_LIMITS,
  buildSetupPayload,
  canStartPrep,
  composerAction,
  followUpSkill,
  resolveServerSetup,
  setupCardIntro,
  startBlockReason,
  type StartGateInput,
  type TAlterSetup,
} from "./setupCard";

const PREP_KINDS: NonNullable<PrepKind>[] = [
  "syllabus",
  "evaluation",
  "archive",
  "document",
  "document-review",
  "form-response",
  "activity",
  "form",
  "assessment-grade",
  "search",
];

/**
 * 리팩터링 전 AlterPanel의 `sendDisabled` 식을 그대로 옮긴 것 (비교 기준).
 * inXxxPrep 플래그는 showPrep && selectedSkill === … 로 만들어지므로 prepKind에서 다시 만든다.
 */
const legacySendDisabled = (g: StartGateInput & { writeModes: WriteModes }) => {
  const k = g.prepKind;
  const inSyllabusPrep = k === "syllabus";
  const inSearchPrep = k === "search";
  const inDocPrep = k === "document";
  const inFormResponsePrep = k === "form-response";
  const inActivityPrep = k === "activity";
  const inFormPrep = k === "form";
  const inPrep = k != null;
  const { docWriteMode, formResponseWriteMode, activityWriteMode, formWriteMode } =
    g.writeModes;
  const draftHasText = g.hasInput;
  return (
    g.usageLimitExceeded ||
    g.isRefining ||
    (inSyllabusPrep ||
    inSearchPrep ||
    (inDocPrep && docWriteMode === "create") ||
    (inFormResponsePrep && formResponseWriteMode === "create") ||
    (inActivityPrep && activityWriteMode === "create") ||
    (inFormPrep && formWriteMode === "create")
      ? g.isWorking || g.attachUploading || !draftHasText
      : inPrep
        ? g.isWorking || g.attachUploading
        : g.isWorking || g.attachUploading || !draftHasText)
  );
};

/** 리팩터링 전 `sendActive` 식 */
const legacySendActive = (g: StartGateInput & { writeModes: WriteModes }) => {
  const k = g.prepKind;
  const inPrep = k != null;
  const { docWriteMode, formResponseWriteMode, activityWriteMode, formWriteMode } =
    g.writeModes;
  return (
    !g.usageLimitExceeded &&
    !g.isRefining &&
    (k === "syllabus" ||
    k === "search" ||
    (k === "document" && docWriteMode === "create") ||
    (k === "form-response" && formResponseWriteMode === "create") ||
    (k === "activity" && activityWriteMode === "create") ||
    (k === "form" && formWriteMode === "create")
      ? !g.isWorking && !g.attachUploading && g.hasInput
      : inPrep
        ? !g.isWorking && !g.attachUploading
        : g.hasInput && !g.isWorking && !g.attachUploading)
  );
};

type WriteModes = {
  docWriteMode: string;
  formResponseWriteMode: string;
  activityWriteMode: string;
  formWriteMode: string;
};

/** AlterPanel의 refineWriteMode: 선택 스킬의 작성 방식 하나만 넘긴다 */
const writeModeFor = (k: PrepKind, modes: WriteModes) => {
  if (k === "document") return modes.docWriteMode;
  if (k === "form-response") return modes.formResponseWriteMode;
  if (k === "activity") return modes.activityWriteMode;
  if (k === "form") return modes.formWriteMode;
  if (k === "archive") return "perStudent";
  return "";
};

const bools = [false, true];
const truthTable: Array<StartGateInput & { writeModes: WriteModes }> = [];
for (const prepKind of [null, ...PREP_KINDS] as PrepKind[]) {
  for (const mode of ["create", "refine"]) {
    const writeModes = {
      docWriteMode: mode,
      formResponseWriteMode: mode,
      activityWriteMode: mode,
      formWriteMode: mode,
    };
    for (const hasInput of bools)
      for (const isWorking of bools)
        for (const isRefining of bools)
          for (const attachUploading of bools)
            for (const usageLimitExceeded of bools) {
              truthTable.push({
                prepKind,
                writeMode: writeModeFor(prepKind, writeModes),
                writeModes,
                hasInput,
                isWorking,
                isRefining,
                attachUploading,
                usageLimitExceeded,
              });
            }
  }
}

describe("canStartPrep — 기존 sendDisabled/sendActive 식과 같다", () => {
  it("진리표 크기 (11 모드 × 2 작성 방식 × 2^5)", () => {
    expect(truthTable).toHaveLength(11 * 2 * 32);
  });

  it.each(truthTable.map((row) => [row] as const))("%j", (row) => {
    const { writeModes, ...gate } = row;
    const next = canStartPrep(gate);
    expect(next).toBe(!legacySendDisabled(row));
    expect(next).toBe(legacySendActive(row));
  });
});

describe("canStartPrep — 막는 조건", () => {
  const ready: StartGateInput = {
    prepKind: "evaluation",
    hasInput: false,
    isWorking: false,
    isRefining: false,
    attachUploading: false,
    usageLimitExceeded: false,
  };

  it("입력 없이도 평가 초안은 시작할 수 있다", () => {
    expect(canStartPrep(ready)).toBe(true);
  });

  it.each([
    "isWorking",
    "attachUploading",
    "usageLimitExceeded",
    "isRefining",
  ] as const)("%s 이면 false", (key) => {
    expect(canStartPrep({ ...ready, [key]: true })).toBe(false);
  });
});

describe("startBlockReason", () => {
  const base: StartGateInput = {
    prepKind: "search",
    hasInput: false,
    isWorking: false,
    isRefining: false,
    attachUploading: false,
    usageLimitExceeded: false,
  };

  it("시작할 수 있으면 null", () => {
    expect(startBlockReason({ ...base, hasInput: true })).toBeNull();
  });

  it("검색은 질문을 요구한다", () => {
    expect(startBlockReason(base)).toBe("찾을 내용을 입력해 주세요.");
  });

  it("새 작성 문서는 입력이나 첨부를 요구한다", () => {
    expect(
      startBlockReason({ ...base, prepKind: "document", writeMode: "create" })
    ).toBe("입력창에 요청을 쓰거나 파일을 첨부해 주세요.");
  });

  it("사용량 초과가 가장 먼저 보인다", () => {
    expect(
      startBlockReason({ ...base, usageLimitExceeded: true, isWorking: true })
    ).toBe("오늘 쓸 수 있는 Alt를 모두 썼어요. 내일 0시부터 다시 쓸 수 있어요.");
  });

  it.each([
    ["isWorking", "지금 작업이 끝나면 시작할 수 있어요."],
    ["isRefining", "요청문을 다듬는 중이에요."],
    ["attachUploading", "첨부를 올리는 중이에요."],
  ] as const)("%s → %s", (key, text) => {
    expect(startBlockReason({ ...base, hasInput: true, [key]: true })).toBe(
      text
    );
  });
});

describe("카드 제목·인사말", () => {
  it.each(PREP_KINDS)("%s 에 제목이 있다", (kind) => {
    expect(SETUP_CARD_TITLE[kind]).toBeTruthy();
    expect(SETUP_CARD_TITLE[kind].length).toBeLessThanOrEqual(
      SETUP_LIMITS.title
    );
  });

  it("인사말은 해요체", () => {
    expect(setupCardIntro("evaluation", false, "초안 작성")).toBe(
      "평가 초안을 준비했어요. 설정이 맞으면 「초안 작성」을 눌러 주세요."
    );
    expect(setupCardIntro("evaluation", true, "다시 작성")).toBe(
      "설정을 바꿔서 다시 해 볼까요?"
    );
    expect(setupCardIntro("search", false, "검색")).toMatch(/주세요\.$/);
  });
});

const OID_A = "6575aaaaaaaaaaaaaaaaaaaa";
const OID_B = "6575bbbbbbbbbbbbbbbbbbbb";

describe("buildSetupPayload", () => {
  it("평가: 학생은 개수만 보내고 이름·id는 없다", () => {
    const setup = buildSetupPayload({
      skill: "evaluation-draft",
      prepKind: "evaluation",
      parts: ["항목 3", "학생 8", "종합 재작성"],
      snapshot: {
        targetLabels: ["성취도", "총평", "태도"],
        contextLabels: ["자기평가"],
        scope: "all",
        fillEmptyOnly: false,
        studentCount: 8,
        guidelineIds: [OID_A],
      },
    });
    expect(setup).toEqual({
      skill: "evaluation-draft",
      prepKind: "evaluation",
      title: "평가 초안",
      parts: ["항목 3", "학생 8", "종합 재작성"],
      options: [
        { key: "targetFields", label: "작성 항목", value: "성취도, 총평, 태도" },
        { key: "contextFields", label: "참고 항목", value: "자기평가" },
        { key: "scope", label: "범위", value: "전체" },
        { key: "fillEmptyOnly", label: "빈 칸만", value: "아니요 · 종합 재작성" },
        { key: "studentCount", label: "학생", value: "8" },
        { key: "guidelineCount", label: "지침", value: "1" },
      ],
      guidelineIds: [OID_A],
    });
    const json = JSON.stringify(setup);
    expect(json).not.toMatch(/studentId|studentName/);
  });

  it("횟수 옵션 값은 숫자 문자열이다", () => {
    const setup = buildSetupPayload({
      skill: "document-review",
      prepKind: "document-review",
      parts: [],
      snapshot: { guidelineIds: [OID_A], learningIds: [OID_B] },
    });
    const counts = setup!.options.filter((o) =>
      /Count$/.test(o.key)
    );
    expect(counts.map((o) => o.key)).toEqual([
      "guidelineCount",
      "learningCount",
    ]);
    counts.forEach((o) => expect(o.value).toMatch(/^\d{1,6}$/));
    expect(setup!.guidelineIds).toEqual([OID_A, OID_B]);
  });

  it("skill과 prepKind 짝이 맞지 않으면 null", () => {
    expect(
      buildSetupPayload({
        skill: "archive-draft",
        prepKind: "evaluation",
        parts: [],
        snapshot: {},
      })
    ).toBeNull();
    expect(
      buildSetupPayload({ skill: "chat", prepKind: null, parts: [], snapshot: {} })
    ).toBeNull();
  });

  it.each(PREP_KINDS)("%s: skill과 prepKind가 짝을 이룬다", (kind) => {
    const setup = buildSetupPayload({
      skill: PREP_KIND_SKILL[kind],
      prepKind: kind,
      parts: [],
      snapshot: {},
    });
    expect(setup?.skill).toBe(PREP_KIND_SKILL[kind]);
    expect(setup?.prepKind).toBe(kind);
  });

  it("서버와 같은 길이·개수로 자른다", () => {
    const long = "가".repeat(200);
    const setup = buildSetupPayload({
      skill: "evaluation-draft",
      prepKind: "evaluation",
      parts: Array.from({ length: 12 }, (_, i) => `${i}${long}`),
      snapshot: {
        targetLabels: Array.from({ length: 40 }, () => "평가항목이름"),
        guidelineIds: [
          ...Array.from({ length: 40 }, (_, i) =>
            i.toString(16).padStart(24, "0")
          ),
          "not-an-object-id",
        ],
      },
    })!;
    expect(setup.parts).toHaveLength(SETUP_LIMITS.parts);
    setup.parts.forEach((p) =>
      expect(p.length).toBeLessThanOrEqual(SETUP_LIMITS.part)
    );
    setup.options.forEach((o) => {
      expect(o.label.length).toBeLessThanOrEqual(SETUP_LIMITS.optionLabel);
      expect(o.value.length).toBeLessThanOrEqual(SETUP_LIMITS.optionValue);
    });
    expect(setup.options.length).toBeLessThanOrEqual(SETUP_LIMITS.options);
    expect(setup.guidelineIds).toHaveLength(SETUP_LIMITS.guidelineIds);
    expect(setup.guidelineIds).not.toContain("not-an-object-id");
  });
});

describe("resolveServerSetup", () => {
  const client: TAlterSetup = {
    skill: "search",
    prepKind: "search",
    title: "검색 준비",
    parts: ["현재 학기"],
    options: [],
    guidelineIds: [],
  };

  it("응답에 필드가 없으면(이전 서버) 화면 값을 유지한다", () => {
    expect(resolveServerSetup({}, client)).toBe(client);
    expect(resolveServerSetup({ setup: undefined }, client)).toBe(client);
    expect(resolveServerSetup(null, client)).toBe(client);
  });

  it("서버가 버리면(null) 카드를 지운다", () => {
    expect(resolveServerSetup({ setup: null }, client)).toBeNull();
  });

  it("서버가 정리한 값을 쓴다", () => {
    const server = { ...client, parts: [] };
    expect(resolveServerSetup({ setup: server }, client)).toBe(server);
  });
});

describe("composerAction — 입력창 보내기(버튼·Enter)", () => {
  const gate = (over: Partial<StartGateInput> = {}): StartGateInput => ({
    prepKind: "evaluation",
    hasInput: false,
    isWorking: false,
    isRefining: false,
    attachUploading: false,
    usageLimitExceeded: false,
    ...over,
  });

  it.each(truthTable.map((row) => [row] as const))(
    "결과 전에는 기존과 같다: %j",
    (row) => {
      const { writeModes, ...g } = row;
      const expected = !canStartPrep(g)
        ? "none"
        : g.prepKind
          ? "startPrep"
          : "send";
      expect(composerAction({ ...g, hasResult: false })).toBe(expected);
    }
  );

  it.each([
    "evaluation",
    "archive",
    "assessment-grade",
    "document-review",
  ] as const)(
    "%s: 결과 뒤 빈 입력창에서 Enter는 아무 실행도 하지 않는다 (보내기 비활성)",
    (prepKind) => {
      // 결과 전에는 입력 없이도 시작되는 스킬이다
      expect(composerAction({ ...gate({ prepKind }), hasResult: false })).toBe(
        "startPrep"
      );
      expect(composerAction({ ...gate({ prepKind }), hasResult: true })).toBe(
        "none"
      );
    }
  );

  it("결과 뒤 입력한 글은 고칠 길이 없으면 질문(chat)으로 간다", () => {
    expect(
      composerAction({ ...gate({ hasInput: true }), hasResult: true })
    ).toBe("askChat");
  });

  it("문서 초안 결과 뒤 입력한 글은 스킬이 그 결과를 다시 다듬는다(#2527)", () => {
    expect(
      composerAction({
        ...gate({ prepKind: "document", writeMode: "create", hasInput: true }),
        hasResult: true,
      })
    ).toBe("refineResult");
  });

  it("시트에 넣은 뒤 이어 쓴 말은 시트 스킬이 지금 시트를 고친다", () => {
    expect(composerAction({ ...gate({ prepKind: "sheet", hasInput: true }), hasResult: true })).toBe("refineResult");
    expect(followUpSkill("sheet")).toBe("sheet-draft");
    expect(followUpSkill("document")).toBe("document-draft");
    expect(followUpSkill("deck")).toBe("deck-draft");
  });

  it("결과 뒤에도 작업 중·사용량 초과면 보내지 않는다", () => {
    expect(
      composerAction({ ...gate({ hasInput: true, isWorking: true }), hasResult: true })
    ).toBe("none");
    expect(
      composerAction({
        ...gate({ hasInput: true, usageLimitExceeded: true }),
        hasResult: true,
      })
    ).toBe("none");
  });

  it("질문 모드(prepKind null)는 hasResult와 관계없이 보통 보내기", () => {
    expect(
      composerAction({ ...gate({ prepKind: null, hasInput: true }), hasResult: true })
    ).toBe("send");
    expect(
      composerAction({ ...gate({ prepKind: null }), hasResult: false })
    ).toBe("none");
  });
});
