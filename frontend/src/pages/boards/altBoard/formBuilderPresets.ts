/**
 * 양식 만들기 화면의 표와 기본값: 설정 칸 순서, 항목 유형 묶음·아이콘, 조건 연산자, 루브릭 틀.
 * 이름은 사전(forms)에서 찾는다. 여기서 만든 기본 이름(옵션 1, 3단계 평가…)은 만드는 사람의
 * 화면 언어로 붙고, 그 뒤로는 양식에 저장된 글이다.
 */
import i18n from "i18n";
import {
  TAltFormField,
  TAltFormFieldType,
  TDisplayConditionOperator,
  TFormRubric,
} from "types/altForm";
import type { FormIconName } from "./formIcons";

/** 새 디자인 목차의 설정 칸 (설정 탭의 section 순서와 같음) */
export const SETTINGS_SECTIONS = [
  "period",
  "submission",
  "grading",
  "approval",
  "access",
  "operation",
  "visibility",
] as const;

/** 접힌 카드·목차에 쓰는 항목 이름 (비어 있으면 유형별 기본 이름) */
export const fieldDisplayLabel = (field: TAltFormField) =>
  field.label ||
  i18n.t(
    field.type === "content" || field.type === "docResponse" || field.type === "aiChat"
      ? `forms:builder.unnamed.${field.type}`
      : "forms:builder.unnamed.field"
  );

export const FIELD_TYPE_ICONS: Record<TAltFormFieldType, FormIconName> = {
  text: "short_text",
  textarea: "notes",
  number: "pin",
  date: "calendar_today",
  multiDate: "date_range",
  time: "schedule",
  file: "attach_file",
  select: "arrow_drop_down_circle",
  multiSelect: "check_box",
  checkbox: "check_box",
  radio: "radio_button_checked",
  userSelect: "person_search",
  rating: "star",
  scale: "linear_scale",
  counter: "exposure_plus_1",
  approval: "verified_user",
  circulation: "forward_to_inbox",
  link: "link",
  content: "article",
  docResponse: "edit_note",
  aiChat: "smart_toy",
  signature: "signature",
  drawing: "draw",
  location: "location_on",
};

type TFieldTypeGroupId = "text" | "choice" | "datetime" | "doc" | "assess" | "media" | "etc";

export const FIELD_TYPE_GROUPS: { id: TFieldTypeGroupId; types: TAltFormFieldType[] }[] = [
  { id: "text", types: ["text", "textarea", "number"] },
  { id: "choice", types: ["radio", "select", "multiSelect"] },
  { id: "datetime", types: ["date", "multiDate", "time"] },
  { id: "doc", types: ["content", "docResponse", "aiChat"] },
  { id: "assess", types: ["rating", "scale", "counter"] },
  { id: "media", types: ["signature", "drawing", "location"] },
  { id: "etc", types: ["file", "userSelect", "approval", "circulation", "link"] },
];

export const CONDITION_OPERATORS: TDisplayConditionOperator[] = [
  "equals",
  "notEquals",
  "contains",
  "before",
  "after",
  "isEmpty",
  "isNotEmpty",
];

export const SYSTEM_VARIABLES = [
  { id: "_system_date", key: "date" },
  { id: "_system_time", key: "time" },
  { id: "_system_day", key: "day" },
] as const;

/** 선택형 항목을 처음 만들 때 넣어 두는 옵션 이름 */
export const defaultOptions = () => [1, 2].map((n) => i18n.t("forms:builder.option", { n }));

export type TRubricTemplate = "three" | "pass" | "blank";

export const createRubricFromTemplate = (template: TRubricTemplate): TFormRubric => {
  const id = crypto.randomUUID();
  if (template === "pass") {
    return {
      id,
      title: i18n.t("forms:builder.rubric.passTitle"),
      levels: [
        { id: crypto.randomUUID(), label: i18n.t("forms:builder.rubric.pass"), points: 1 },
        { id: crypto.randomUUID(), label: i18n.t("forms:builder.rubric.fail"), points: 0 },
      ],
    };
  }
  if (template === "blank") {
    return {
      id,
      title: i18n.t("forms:builder.rubric.newTitle"),
      levels: [{ id: crypto.randomUUID(), label: "", description: "", points: undefined }],
    };
  }
  return {
    id,
    title: i18n.t("forms:builder.rubric.threeTitle"),
    levels: [
      { id: crypto.randomUUID(), label: i18n.t("forms:builder.rubric.excellent"), description: "", points: 3 },
      { id: crypto.randomUUID(), label: i18n.t("forms:builder.rubric.average"), description: "", points: 2 },
      { id: crypto.randomUUID(), label: i18n.t("forms:builder.rubric.poor"), description: "", points: 1 },
    ],
  };
};

export const rubricSummaryText = (rubric: TFormRubric): string => {
  const n = rubric.levels?.length || 0;
  const pts = (rubric.levels || [])
    .map((l) => l.points)
    .filter((p): p is number => p != null && Number.isFinite(Number(p)))
    .map(Number);
  if (n === 0) return i18n.t("forms:builder.rubric.noLevels");
  if (pts.length === 0) return i18n.t(n === 1 ? "forms:builder.rubric.levelsOne" : "forms:builder.rubric.levelsMany", { n });
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  return min === max
    ? i18n.t("forms:builder.rubric.levelsPoints", { n, max })
    : i18n.t("forms:builder.rubric.levelsRange", { n, min, max });
};
