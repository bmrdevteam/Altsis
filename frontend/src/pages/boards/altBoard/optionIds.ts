/**
 * 보기의 바뀌지 않는 번호(#2676). 만들기 화면이 보기를 고치고 더하고 지울 때 번호를 함께 옮겨, 서버가 낸 답과 표시 조건을
 * 짐작 없이 따라 바꾸게 한다. 번호가 없는 옛 양식은 자리로 매긴다(서버 services/optionIds.js와 같은 규칙).
 */
import type { TAltFormField } from "types/altForm";
import { answerAfterRemove, answerAfterRename } from "./quizAnswerKey";

const newId = () => crypto.randomUUID();

/** 이 칸 보기들의 번호 */
export const optionIdsOf = (field: Pick<TAltFormField, "options" | "optionIds">): string[] => {
  const { options = [], optionIds } = field;
  return optionIds?.length === options.length && new Set(optionIds).size === optionIds.length ? optionIds : options.map((_, i) => `o${i + 1}`);
};

type TCondition = NonNullable<TAltFormField["displayCondition"]>["conditions"][number];

/** 값이 그 문항의 보기 하나면 번호를 단다. 아니면 번호를 뗀다. */
export const linkCondition = (cond: TCondition, target?: TAltFormField): TCondition => {
  const { optionId, ...rest } = cond;
  const at = target?.options?.indexOf(cond.value) ?? -1;
  return at >= 0 && target ? { ...rest, optionId: optionIdsOf(target)[at] } : rest;
};

const mapConditions = (fields: TAltFormField[], change: (cond: TCondition) => TCondition) =>
  fields.map((f) => (f.displayCondition?.conditions?.length ? { ...f, displayCondition: { ...f.displayCondition, conditions: f.displayCondition.conditions.map(change) } } : f));

/** 저장된 칸들을 만들기 화면에 올릴 때: 빠진 번호를 채운다 */
export const withOptionIds = (fields: TAltFormField[]): TAltFormField[] => {
  const numbered = fields.map((f) => (f.options ? { ...f, optionIds: optionIdsOf(f) } : f));
  return mapConditions(numbered, (cond) => linkCondition(cond, numbered.find((f) => f._id === cond.fieldId)));
};

/** 보기 글 고치기. 정답과 그 보기를 가리키는 표시 조건도 새 글이 된다. */
export const renameOption = (fields: TAltFormField[], fieldIndex: number, optionIndex: number, text: string): TAltFormField[] => {
  const field = fields[fieldIndex];
  if (!field?.options) return fields;
  const optionIds = optionIdsOf(field);
  const id = optionIds[optionIndex];
  const next = {
    ...field,
    options: field.options.map((o, j) => (j === optionIndex ? text : o)),
    optionIds,
    correctAnswer: answerAfterRename(field.correctAnswer, field.options[optionIndex] ?? "", text),
  };
  return mapConditions(
    fields.map((f, i) => (i === fieldIndex ? next : f)),
    (cond) => (cond.fieldId === field._id && cond.optionId === id ? { ...cond, value: text } : cond)
  );
};

/** 보기 하나 지우기. 정답에서도 빠진다. */
export const removeOptionAt = (field: TAltFormField, optionIndex: number): TAltFormField => ({
  ...field,
  options: field.options?.filter((_, j) => j !== optionIndex),
  optionIds: optionIdsOf(field).filter((_, j) => j !== optionIndex),
  correctAnswer: answerAfterRemove(field.correctAnswer, field.options?.[optionIndex] ?? ""),
});

/** at 자리에 보기를 끼운다 */
export const insertOptions = (field: TAltFormField, at: number, texts: string[]): TAltFormField => {
  const options = [...(field.options || [])];
  const optionIds = [...optionIdsOf(field)];
  options.splice(at, 0, ...texts);
  optionIds.splice(at, 0, ...texts.map(newId));
  return { ...field, options, optionIds };
};
