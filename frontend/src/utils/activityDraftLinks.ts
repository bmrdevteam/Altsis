/**
 * 활동 초안의 문항끼리 이은 것: 앞의 답에 따라 보이기(displayCondition)와 자리 수(duplicateCheck).
 * 서버 services/activityLinks.js가 만든다. 문항은 id로 가리키므로 id를 바꿀 때 함께 바꾼다.
 */
import type { TAltFormField, TDisplayCondition } from "types/altForm";

type TLinked = { _id: string; displayCondition?: TDisplayCondition };

/** 초안 문항에 적힌 이음을 읽는다. 앞에 없는 문항을 가리키면 버린다. */
export const readFieldLinks = (raw: any, before: { _id: string }[]): Pick<TAltFormField, "displayCondition" | "duplicateCheck"> => {
  const shown = raw?.displayCondition;
  const conditions = Array.isArray(shown?.conditions) ? shown.conditions : [];
  const known = conditions.length > 0 && conditions.every(({ fieldId }: { fieldId: string }) => before.some(({ _id }) => _id === String(fieldId)));
  const seats = Math.floor(Number(raw?.duplicateCheck?.allowedCount));
  return {
    ...(shown?.enabled && known ? { displayCondition: { enabled: true, logic: shown.logic === "or" ? "or" : "and", conditions } } : {}),
    ...(raw?.duplicateCheck?.enabled && seats >= 1
      ? { duplicateCheck: { enabled: true, mode: raw.duplicateCheck.mode === "preRegistration" ? "preRegistration" : "free", allowedCount: seats } }
      : {}),
  };
};

/** 바뀐 id(옛 id → 새 id)를 조건에도 적는다. */
export const renameFieldLinks = <T extends TLinked>(field: T, renamed: ReadonlyMap<string, string>): T => {
  const { displayCondition } = field;
  if (!displayCondition?.conditions?.some(({ fieldId }) => renamed.has(fieldId))) return field;
  const conditions = displayCondition.conditions.map((one) => ({ ...one, fieldId: renamed.get(one.fieldId) ?? one.fieldId }));
  return { ...field, displayCondition: { ...displayCondition, conditions } };
};

export const sameLabel = (label: unknown) =>
  String(label || "").replace(/\s+/g, "").replace(/[*:：]$/, "").toLowerCase();

/**
 * 초안 문항이 지금 문항과 이름·형식이 같으면 지금 문항의 id를 이어 쓴다(#765).
 * 새 id를 붙이면 저장할 때 그 문항이 지워진 것으로 보여 이미 받은 응답이 문항과 끊긴다.
 */
export const keepActivityFieldIds = <T extends { _id: string; label?: string; type?: string }>(
  current: { _id?: string; label?: string; type?: string }[],
  next: T[]
): T[] => {
  const used = new Set<string>();
  const renamed = new Map<string, string>();
  const kept = next.map((field) => {
    const match = (current || []).find(
      (f) =>
        f?._id &&
        !used.has(String(f._id)) &&
        f.type === field.type &&
        sameLabel(f.label) &&
        sameLabel(f.label) === sameLabel(field.label)
    );
    if (!match?._id) return field;
    used.add(String(match._id));
    renamed.set(String(field._id), String(match._id));
    return { ...field, _id: String(match._id) };
  });
  return kept.map((field) => renameFieldLinks(field, renamed));
};
