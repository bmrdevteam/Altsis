/**
 * 활동의 「입금 계좌」 칸: 안내 문서(content)에 받는 계좌를 붙인 것. 응답 값이 없다.
 * 칸 종류를 새로 만들지 않아, 응답·시트·결재·검색은 안내 문서와 똑같이 다룬다.
 * 화면 쪽 짝은 frontend/src/pages/boards/altBoard/deposit/depositAccount.ts.
 */

/** 받는 금액의 상한(원). 잘못 친 숫자를 막는 값이다. */
const MAX_AMOUNT = 100_000_000;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * 저장할 계좌로 다듬는다. 모르는 키와 모양이 틀린 값은 버린다.
 * @param {unknown} value
 * @returns {{ bank: string, account: string, holder: string, amount?: number }|undefined} 계좌 칸이 아니면 undefined
 */
export const depositOf = (value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const bank = text(value.bank, 3);
  const amount = Number(value.amount);
  return {
    bank: /^[0-9]{3}$/.test(bank) ? bank : "",
    account: text(value.account, 60).replace(/[^0-9-]/g, "").slice(0, 30),
    holder: text(value.holder, 40),
    ...(Number.isInteger(amount) && amount > 0 && amount <= MAX_AMOUNT ? { amount } : {}),
  };
};

/** 학교 밖으로 나갈 수 있는 쓰임(내려받기·템플릿)에 싣는 모양: 칸은 남기고 계좌와 예금주는 비운다. */
export const withoutAccount = (value) => {
  const deposit = depositOf(value);
  return deposit && { ...deposit, bank: "", account: "", holder: "" };
};
