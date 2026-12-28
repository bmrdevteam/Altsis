import i18n from "i18n";
import { TAltFormField } from "types/altForm";

export type TFreeDupListState = {
  ready: boolean;
  options: string[];
  /** 값마다 남은 자리. 예전 서버는 보내지 않는다. */
  left?: Record<string, number>;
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

export type TFreeDupChoiceItem = {
  value: string;
  disabled: boolean;
  /** 남은 자리. 아직 셀 수 없으면 없다. */
  left?: number;
};

const choiceItems = (
  options: string[] | undefined,
  disabled: boolean,
  state?: TFreeDupListState
): TFreeDupChoiceItem[] => {
  const items: TFreeDupChoiceItem[] = [];
  const seen = new Set<string>();
  const available = state ? new Set(state.options) : null;
  for (const option of options || []) {
    if (typeof option !== "string" || option === "" || seen.has(option)) {
      continue;
    }
    seen.add(option);
    const busy = available ? !available.has(option) : false;
    items.push({
      value: option,
      disabled: disabled || busy,
      ...(available ? { left: busy ? 0 : state?.left?.[option] ?? 1 } : {}),
    });
  }
  return items;
};

/**
 * 보기는 항상 양식 순서 그대로 보여 준다.
 * 날짜·교시가 비었거나 이미 찬 값은 선택할 수 없다.
 * 다른 선택 필드만 비어 있으면 서로 막을 수 있게 그대로 고를 수 있다.
 */
export const freeDupChoiceItems = (
  field: TAltFormField,
  dupFields: TAltFormField[],
  data: Record<string, unknown>,
  state: TFreeDupListState | undefined
): TFreeDupChoiceItem[] => {
  const missing = missingDupSiblings(field, dupFields, data);
  if (blockedByOpenValue(missing, dupFields)) {
    return choiceItems(field.options, true);
  }
  if (missing.length > 0) return choiceItems(field.options, false);
  if (!state?.settled || state.failed || !state.ready) {
    return choiceItems(field.options, true);
  }
  return choiceItems(field.options, false, state);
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
  const shown = freeDupChoiceItems(field, dupFields, data, state);
  if (blockedByOpenValue(missing, dupFields)) {
    const names = missing
      .filter((sibling) => !isFreeDupChoiceField(sibling, dupFields))
      .map((sibling) => sibling.label || i18n.t("forms:sheet.col.item"))
      .join(", ");
    return i18n.t("forms:misc.dup.pickFirst", { names });
  }
  if (missing.length > 0) return "";
  if (!state || !state.settled) return i18n.t("forms:misc.dup.checking");
  if (state.failed) return i18n.t("forms:misc.dup.failed");
  if (!state.ready) {
    return i18n.t("forms:misc.dup.pickOther");
  }
  if (!shown.some((item) => !item.disabled)) {
    return siblingDupFields(field, dupFields).length > 0
      ? i18n.t("forms:misc.dup.noneAtTime")
      : i18n.t("forms:misc.dup.none");
  }
  return "";
};
