import { TAltFormField } from "types/altForm";

export type TFreeDupListState = {
  ready: boolean;
  options: string[];
  failed: boolean;
  settled: boolean;
};

/** 자유 모드 중복 검사가 켜진 선택·라디오. 목록을 남은 값으로 줄인다. */
export const isFreeDupChoiceField = (
  field: TAltFormField,
  dupFields: TAltFormField[]
) => {
  if (field.type !== "select" && field.type !== "radio") return false;
  if (!field.duplicateCheck?.enabled) return false;
  const mode = dupFields[0]?.duplicateCheck?.mode || "free";
  return mode === "free" && dupFields.some((item) => item._id === field._id);
};

export const siblingDupFields = (
  field: TAltFormField,
  dupFields: TAltFormField[]
) => dupFields.filter((item) => item._id !== field._id);

export const dupValueFilled = (value: unknown) => {
  if (value == null || value === "") return false;
  if (Array.isArray(value)) {
    return value.some((item) => item != null && item !== "");
  }
  return true;
};

export const missingDupSiblings = (
  field: TAltFormField,
  dupFields: TAltFormField[],
  data: Record<string, unknown>
) =>
  siblingDupFields(field, dupFields).filter(
    (sibling) => !dupValueFilled(data[sibling._id])
  );

/** 날짜·시간표처럼 선택 목록이 아닌 값이 비어 있으면 목록을 비운다. */
const blockedByOpenValue = (
  missing: TAltFormField[],
  dupFields: TAltFormField[]
) => missing.some((sibling) => !isFreeDupChoiceField(sibling, dupFields));

/**
 * 화면에 보여줄 옵션.
 * 날짜나 교시가 비어 있으면 빈 목록이다.
 * 다른 선택 필드만 비어 있으면 양식 옵션을 그대로 두어 서로 막지 않는다.
 */
export const freeDupShownOptions = (
  field: TAltFormField,
  dupFields: TAltFormField[],
  data: Record<string, unknown>,
  state: TFreeDupListState | undefined
) => {
  const missing = missingDupSiblings(field, dupFields, data);
  if (blockedByOpenValue(missing, dupFields)) return [];
  if (missing.length > 0) return field.options || [];
  if (!state?.settled || state.failed || !state.ready) return [];
  return state.options;
};

/** 고른 값이 더 이상 목록에 없거나, 날짜·교시가 비면 지운다. */
export const shouldClearFreeDupValue = (
  field: TAltFormField,
  dupFields: TAltFormField[],
  data: Record<string, unknown>,
  state: TFreeDupListState | undefined
) => {
  if (!state?.settled || state.failed) return false;
  const current = data[field._id];
  if (current == null || current === "") return false;
  const missing = missingDupSiblings(field, dupFields, data);
  if (blockedByOpenValue(missing, dupFields)) return true;
  if (!state.ready) return false;
  return typeof current !== "string" || !state.options.includes(current);
};

export const freeDupChoiceHint = (
  field: TAltFormField,
  dupFields: TAltFormField[],
  data: Record<string, unknown>,
  state: TFreeDupListState | undefined
) => {
  const missing = missingDupSiblings(field, dupFields, data);
  const shown = freeDupShownOptions(field, dupFields, data, state);
  if (blockedByOpenValue(missing, dupFields)) {
    const names = missing
      .filter((sibling) => !isFreeDupChoiceField(sibling, dupFields))
      .map((sibling) => sibling.label || "항목")
      .join(", ");
    return `${names} 항목을 먼저 선택하면 가능한 항목만 표시됩니다.`;
  }
  if (missing.length > 0) return "";
  if (!state || !state.settled) return "가능한 항목을 확인하는 중...";
  if (state.failed) return "가능한 항목을 불러오지 못했습니다.";
  if (!state.ready) {
    return "다른 항목을 먼저 선택하면 가능한 항목만 표시됩니다.";
  }
  if (shown.length === 0) {
    return siblingDupFields(field, dupFields).length > 0
      ? "이 시간에는 선택할 수 있는 항목이 없습니다."
      : "선택할 수 있는 항목이 없습니다.";
  }
  return "";
};
