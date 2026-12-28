/**
 * 활동의 「입금 계좌」 칸: 있는 칸 종류에 받는 계좌(deposit)를 붙인 것. 칸 종류를 새로 만들지 않아 응답·시트·결재·검색은 그 종류대로 다룬다.
 *  - 안내 문서(content): 금액이 하나이거나 정하지 않음. 응답 값이 없다.
 *  - 단일 선택(radio)·복수 선택(multiSelect): 보기마다 금액(prices)이 있고, 고른 보기가 응답으로 남는다.
 * 보기의 금액은 보기 번호(services/optionIds.js)로 잇는다. 보기를 고치거나 옮겨도 다른 보기의 금액이 되지 않는다.
 * 화면 쪽 짝은 frontend/src/pages/boards/altBoard/deposit/depositAccount.ts.
 */

const CHOICE_TYPES = ["radio", "multiSelect"];

/** 받는 금액의 상한(원). 잘못 친 숫자를 막는 값이다. */
const MAX_AMOUNT = 100_000_000;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const isAmount = (amount, min) => Number.isInteger(amount) && amount >= min && amount <= MAX_AMOUNT;

const pricesOf = (value) =>
  (Array.isArray(value) ? value : [])
    .map((price) => ({ optionId: text(price?.optionId, 40), amount: price?.amount }))
    .filter(({ optionId, amount }) => optionId && isAmount(amount, 0));

/**
 * 칸에 저장할 계좌로 다듬는다. 모르는 키와 모양이 틀린 값은 버린다.
 * @param {{ type?: string, deposit?: unknown }} field
 * @returns {{ bank: string, account: string, holder: string, amount?: number, prices?: { optionId: string, amount: number }[] }|undefined} 계좌 칸이 아니면 undefined
 */
export const depositOf = ({ type, deposit: value } = {}) => {
  const choice = CHOICE_TYPES.includes(type);
  if (!choice && type !== "content") return undefined;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const bank = text(value.bank, 3);
  const account = {
    bank: /^[0-9]{3}$/.test(bank) ? bank : "",
    account: text(value.account, 60).replace(/[^0-9-]/g, "").slice(0, 30),
    holder: text(value.holder, 40),
  };
  if (choice) return { ...account, prices: pricesOf(value.prices) };
  return isAmount(value.amount, 1) ? { ...account, amount: value.amount } : account;
};

/** 보기 번호가 from에서 to로(같은 자리끼리) 바뀔 때 금액이 따라간다. 없는 보기의 금액은 버린다. */
export const movePrices = (deposit, from, to) => {
  if (!deposit?.prices) return deposit;
  const at = new Map(from.map((id, index) => [id, to[index]]));
  return { ...deposit, prices: deposit.prices.flatMap(({ optionId, amount }) => (at.get(optionId) ? [{ optionId: at.get(optionId), amount }] : [])) };
};

/** 학교 밖으로 나갈 수 있는 쓰임(내려받기·템플릿)에 싣는 모양: 칸은 남기고 계좌와 예금주는 비운다. */
export const withoutAccount = (field) => {
  const deposit = depositOf(field);
  return deposit && { ...deposit, bank: "", account: "", holder: "" };
};
