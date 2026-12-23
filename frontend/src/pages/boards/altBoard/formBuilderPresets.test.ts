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
