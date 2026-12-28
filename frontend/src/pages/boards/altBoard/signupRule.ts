/**
 * 활동의 「신청 방식」. 저장은 예전 그대로 문항마다의 duplicateCheck이고, 여기서 활동 하나의 규칙으로 읽고 쓴다.
 * 서버는 묶인 문항 가운데 첫 문항의 방식과 수만 쓴다(services/dupCounters.js, preRegSlots.js). 그래서 읽을 때도
 * 첫 문항의 값을 보이고, 고칠 때 묶인 문항 모두에 같은 값을 적는다.
 */
import type { TAltFormField, TAltFormFieldType, TDuplicateCheck } from "types/altForm";

/** none 제한 없음, firstCome 선착순(문항 하나), reserve 자리 예약(문항 여럿), slots 정한 자리(만들어 둔 자리만) */
export type TSignupMode = "none" | "firstCome" | "reserve" | "slots";
export type TSignupRule = { mode: TSignupMode; fieldIds: string[]; limit: number };

export const SIGNUP_MODES: TSignupMode[] = ["none", "firstCome", "reserve", "slots"];

const CHOICE_TYPES: TAltFormFieldType[] = ["radio", "select", "multiSelect"];
const DATE_TYPES: TAltFormFieldType[] = ["date", "multiDate"];
/** 새로 묶을 수 있는 문항. 이미 묶인 문항은 이 밖의 유형이어도 그대로 보인다. */
const PICKABLE_TYPES: TAltFormFieldType[] = [...CHOICE_TYPES, ...DATE_TYPES, "time", "text", "number"];

const isGuarded = (field: TAltFormField) => !!field.duplicateCheck?.enabled;
const isPickable = (field: TAltFormField) => PICKABLE_TYPES.includes(field.type) && field.permission !== "owner" && !field.deposit;
export const isChoiceField = (field: TAltFormField) => CHOICE_TYPES.includes(field.type);

export const signupRuleOf = (fields: TAltFormField[]): TSignupRule => {
  const guarded = fields.filter(isGuarded);
  const first = guarded[0]?.duplicateCheck;
  if (!first) return { mode: "none", fieldIds: [], limit: 1 };
  const mode = first.mode === "preRegistration" ? "slots" : guarded.length === 1 ? "firstCome" : "reserve";
  return { mode, fieldIds: guarded.map((field) => field._id), limit: Number(first.allowedCount) || 1 };
};

/** 규칙을 문항에 적는다. 묶이지 않은 문항은 손대지 않고, 풀린 문항은 끄기만 한다. */
export const applySignupRule = (fields: TAltFormField[], rule: TSignupRule): TAltFormField[] => {
  const picked = new Set(rule.mode === "none" ? [] : rule.fieldIds);
  const saved: TDuplicateCheck = {
    enabled: true,
    mode: rule.mode === "slots" ? "preRegistration" : "free",
    allowedCount: Math.max(1, Math.floor(Number(rule.limit)) || 1),
  };
  return fields.map((field) => {
    if (picked.has(field._id)) return { ...field, duplicateCheck: { ...saved } };
    if (!isGuarded(field)) return field;
    return { ...field, duplicateCheck: { ...field.duplicateCheck!, enabled: false } };
  });
};

/** 방식을 고를 때 먼저 묶어 둘 문항. 이미 묶인 문항이 있으면 이어서 쓴다. */
const firstPicks = (fields: TAltFormField[], mode: TSignupMode): string[] => {
  const open = fields.filter(isPickable);
  const choice = open.find(isChoiceField);
  const day = open.find((field) => DATE_TYPES.includes(field.type));
  if (mode === "firstCome") return [choice ?? day ?? open[0]].flatMap((field) => (field ? [field._id] : []));
  const time = open.find((field) => field.type === "time");
  const picks = [day, time, choice].flatMap((field) => (field ? [field._id] : []));
  return picks.length ? picks : open.slice(0, 1).map((field) => field._id);
};

/** 방식마다 떠나기 전의 규칙 */
export type TSignupMemory = Partial<Record<TSignupMode, TSignupRule>>;

/**
 * 방식을 바꾼 규칙. 이 화면에서 쓰던 방식으로 돌아오면(memory) 그때 묶은 문항과 수를 되살린다.
 * 처음 고르는 방식이면 지금 묶인 문항을 이어서 쓰고, 선착순은 문항 하나만 보므로 첫 문항만 남긴다.
 */
export const switchSignupMode = (fields: TAltFormField[], rule: TSignupRule, mode: TSignupMode, memory: TSignupMemory = {}): TSignupRule => {
  if (mode === "none") return { mode, fieldIds: [], limit: rule.limit };
  const before = memory[mode];
  const still = fields.filter((field) => before?.fieldIds.includes(field._id)).map((field) => field._id);
  if (before && still.length) return { ...before, fieldIds: still };
  const kept = mode === "firstCome" ? rule.fieldIds.slice(0, 1) : rule.fieldIds;
  // 선착순에서 자리 예약으로: 하나만 묶여 있으면 함께 볼 문항을 더 넣어 준다
  const more = kept.length > 1 || mode === "firstCome" ? [] : firstPicks(fields, mode);
  const ids = kept.length ? [...kept, ...more] : firstPicks(fields, mode);
  return { mode, fieldIds: Array.from(new Set(ids)), limit: rule.limit };
};

/** 더 묶을 수 있는 문항 */
export const signupCandidates = (fields: TAltFormField[], rule: TSignupRule) =>
  fields.filter((field) => isPickable(field) && !rule.fieldIds.includes(field._id));

/** 문항 유형을 바꾸거나 복사할 때: 묶일 수 없는 유형이 되면 규칙에서 뺀다(예전에는 화면에 안 보인 채 남았다). */
export const guardAfterTypeChange = (field: TAltFormField, nextType: TAltFormFieldType) =>
  PICKABLE_TYPES.includes(nextType) ? field.duplicateCheck : undefined;

/** 접힌 문항 카드에 붙는 이름표. 묶이지 않았으면 null. */
export const signupBadgeOf = (rule: TSignupRule, field: TAltFormField): Exclude<TSignupMode, "none"> | null =>
  rule.mode !== "none" && rule.fieldIds.includes(field._id) ? rule.mode : null;
