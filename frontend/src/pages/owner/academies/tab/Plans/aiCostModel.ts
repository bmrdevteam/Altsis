import { intlLocale } from "i18n/format";

/** 작은 금액이 $0.00으로 보이지 않게 1달러 아래는 소수 넷째 자리까지 적는다. */
export const formatUsd = (amount: number): string =>
  amount.toLocaleString(intlLocale(), {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: amount > 0 && amount < 1 ? 4 : 2,
  });

/** "2026-12"에서 step달 옮긴 달 */
export const shiftMonth = (month: string, step: number): string => {
  const [year, index] = month.split("-").map(Number);
  const months = year * 12 + (index - 1) + step;
  return `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, "0")}`;
};
