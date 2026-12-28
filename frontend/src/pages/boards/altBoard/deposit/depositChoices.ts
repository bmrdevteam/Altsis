import type { TAltFormField } from "types/altForm";
import { insertOptions, optionIdsOf, removeOptionAt } from "../optionIds";

/** 「입금 계좌」에서 고르는 금액. 보기는 선택 문항의 보기 그대로이고 금액은 보기 번호로 잇는다. */
export const hasChoices = (field: TAltFormField): boolean => field.type === "radio" || field.type === "multiSelect";

export const priceAt = (field: TAltFormField, index: number): number | undefined => {
  const id = optionIdsOf(field)[index];
  return field.deposit?.prices?.find((price) => price.optionId === id)?.amount;
};

export const withPrice = (field: TAltFormField, index: number, amount: number | undefined): TAltFormField => {
  if (!field.deposit) return field;
  const optionIds = optionIdsOf(field);
  const optionId = optionIds[index];
  const others = (field.deposit.prices || []).filter((price) => price.optionId !== optionId);
  return { ...field, optionIds, deposit: { ...field.deposit, prices: amount === undefined ? others : [...others, { optionId, amount }] } };
};

/** 보기 하나 더하기. 금액이 하나이던 칸은 그 금액을 첫 보기로 두고 고르는 칸이 된다. */
export const addChoice = (field: TAltFormField, nameOf: (n: number) => string): TAltFormField => {
  if (!field.deposit) return field;
  if (hasChoices(field)) return insertOptions(field, field.options?.length || 0, [nameOf((field.options?.length || 0) + 1)]);
  const { amount, ...account } = field.deposit;
  const base: TAltFormField = { ...field, type: "radio", options: [], optionIds: [], deposit: { ...account, prices: [] } };
  return withPrice(insertOptions(base, 0, [nameOf(1), nameOf(2)]), 0, amount);
};

/** 보기 하나 지우기. 모두 지우면 다시 금액이 하나인 칸이 된다. */
export const removeChoice = (field: TAltFormField, index: number): TAltFormField => {
  if (!field.deposit) return field;
  const amount = priceAt(field, index);
  const next = removeOptionAt(withPrice(field, index, undefined), index);
  if (next.options?.length) return next;
  const { prices, ...account } = field.deposit;
  return { ...next, type: "content", required: false, deposit: { ...account, ...(amount ? { amount } : {}) } };
};

export const pickedOptions = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : typeof value === "string" && value ? [value] : [];

/** 고른 보기의 금액을 더한 것. 금액을 적지 않은 보기가 있으면 합을 알 수 없다. */
export const totalOf = (field: TAltFormField, value: unknown): number | undefined => {
  const picked = pickedOptions(value);
  const amounts = (field.options || []).flatMap((option, index) => (picked.includes(option) ? [priceAt(field, index)] : []));
  return amounts.length && amounts.every((amount) => amount !== undefined) ? amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0) : undefined;
};
