import { randomUUID } from "crypto";
import i18n from "i18n";
import { weekdayLabel } from "i18n/format";
import { formBuilderAlterLabel } from "./boardAlterContext";
import { fieldTypeLabel } from "./formFieldLabel";
import {
  CONDITION_OPERATORS,
  FIELD_TYPE_GROUPS,
  SETTINGS_SECTIONS,
  SYSTEM_VARIABLES,
  createRubricFromTemplate,
  defaultOptions,
  fieldDisplayLabel,
  rubricSummaryText,
} from "./formBuilderPresets";
import { WEEKDAY_LABELS_MON_FIRST } from "./weekdaySchedule";
import { TAltFormField } from "types/altForm";

const field = (over: Partial<TAltFormField>) => ({ _id: "f", label: "", type: "text", ...over }) as TAltFormField;

// jsdom에는 crypto.randomUUID가 없다
beforeAll(() => {
  Object.defineProperty(globalThis, "crypto", { value: { randomUUID }, configurable: true });
});

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("양식 만들기 기본값 (한국어는 전과 같은 글자)", () => {
  test("옵션과 루브릭 틀", () => {
    expect(defaultOptions()).toEqual(["옵션 1", "옵션 2"]);
    const three = createRubricFromTemplate("three");
    expect(three.title).toBe("3단계 평가");
    expect(three.levels.map((l) => [l.label, l.points])).toEqual([["우수", 3], ["보통", 2], ["미흡", 1]]);
    const pass = createRubricFromTemplate("pass");
    expect([pass.title, ...pass.levels.map((l) => l.label)]).toEqual(["통과/미통과", "통과", "미통과"]);
    expect(createRubricFromTemplate("blank").title).toBe("새 루브릭");
  });

  test("루브릭 요약", () => {
    expect(rubricSummaryText({ id: "r", title: "", levels: [] })).toBe("수준 없음");
    expect(rubricSummaryText(createRubricFromTemplate("blank"))).toBe("1수준");
    expect(rubricSummaryText(createRubricFromTemplate("three"))).toBe("3수준 · 1~3점");
    expect(
      rubricSummaryText({ id: "r", title: "", levels: [{ id: "a", label: "", points: 2 }, { id: "b", label: "", points: 2 }] })
    ).toBe("2수준 · 2점");
  });

  test("이름 없는 항목의 이름", () => {
    expect(fieldDisplayLabel(field({ label: "질문 1" }))).toBe("질문 1");
    expect(fieldDisplayLabel(field({ type: "content" }))).toBe("(안내 문서)");
    expect(fieldDisplayLabel(field({ type: "docResponse" }))).toBe("(응답 문서)");
    expect(fieldDisplayLabel(field({ type: "aiChat" }))).toBe("(AI 챗봇)");
    expect(fieldDisplayLabel(field({ type: "radio" }))).toBe("(이름 없음)");
  });

  test("요일 이름은 값(월…일)과 같다 — 조건 값으로 저장되는 글자", () => {
    WEEKDAY_LABELS_MON_FIRST.forEach(({ day, label }) => expect(weekdayLabel(day)).toBe(label));
  });

  test("Alter 화면 이름은 화면 언어와 상관없이 한국어", async () => {
    await i18n.changeLanguage("en");
    expect(formBuilderAlterLabel("과학")).toBe("과학 · 활동");
    expect(formBuilderAlterLabel(undefined)).toBe("활동 작성");
  });
});

describe("양식 만들기 표의 키는 사전에 있다", () => {
  test.each(["ko", "en"])("%s", (lng) => {
    const has = (key: string) => i18n.exists(key, { lng, fallbackLng: [] });
    SETTINGS_SECTIONS.forEach((id) => expect(has(`forms:builder.section.${id}`)).toBe(true));
    CONDITION_OPERATORS.forEach((id) => expect(has(`forms:builder.operator.${id}`)).toBe(true));
    SYSTEM_VARIABLES.forEach(({ key }) => expect(has(`forms:builder.systemVar.${key}`)).toBe(true));
    FIELD_TYPE_GROUPS.forEach(({ id, types }) => {
      expect(has(`forms:builder.typeGroup.${id}`)).toBe(true);
      types.forEach((type) => expect(has(`forms:fieldType.${type}`)).toBe(true));
    });
  });

  test("영어 화면의 기본 이름", async () => {
    await i18n.changeLanguage("en");
    expect(defaultOptions()).toEqual(["Option 1", "Option 2"]);
    expect(fieldTypeLabel("text")).toBe("Short answer");
    expect(fieldTypeLabel("없는유형")).toBe("");
    expect(weekdayLabel(1)).toBe("Mon");
  });
});

describe("응답 작성 화면이 쓰는 것", () => {
  test("조건에 쓰는 요일 값은 화면 언어와 상관없이 한국어", async () => {
    const { WEEKDAY_LABELS } = await import("./weekdaySchedule");
    await i18n.changeLanguage("en");
    expect(WEEKDAY_LABELS.join("")).toBe("일월화수목금토");
  });

  test("Alter 화면 이름과 요약은 전과 같은 글자", async () => {
    const ctx = await import("./boardAlterContext");
    expect(ctx.formResponseAlterLabel("과학", "실험 보고", true)).toBe("과학 · 실험 보고");
    expect(ctx.formResponseAlterLabel(undefined, undefined, false)).toBe("양식 응답");
    expect(ctx.formViewAlterLabel("과학", "실험 보고", true, true)).toBe("과학 · 실험 보고 · 응답 보기");
    expect(ctx.formViewAlterLabel(undefined, "", true, false)).toBe("활동 · 활동");
    expect(ctx.formViewAlterLabel("과학", undefined, false, false)).toBe("과학");
    expect(ctx.formViewAlterSummary("실험 보고", true, 2)).toBe(
      "활동 「실험 보고」 내 응답 보기 — 내가 제출한 응답 2건. 이 화면에서는 응답을 쓰지 않습니다."
    );
  });

  test("요일까지 적는 날짜는 전과 같은 글자", async () => {
    const { formatDateTimeWithWeekday } = await import("i18n/format");
    const at = "2026-12-08T01:30:00.000Z";
    expect(formatDateTimeWithWeekday(at)).toBe(
      new Date(at).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit" })
    );
  });
});
