/**
 * 앞에서 예산을 말한 일의 결과 보고서에 예산 대비 집행률과 잔액을 적게 한다.
 * 예산 700,000원, 품의 590,000원, 실제 구입 510,000원인 보고서가 품의와의 차액만 적고 그것을 「남은 예산」이라 불렀다(2026-12-29 #2847 77~79묶음).
 */
import { contractFor } from "./docContracts.js";

const BUDGET = "예산";
const WON = "원";
const TEN_THOUSAND = "만";
/** 「예산은 70만 원」「예산 700,000원」: 예산이라는 말 바로 뒤의 돈. */
const AMOUNT_RE = /^[^\d\n.]{0,8}(\d[\d,]*)\s?(\p{L})\s?(\p{L})?/u;

/** 사용자가 마지막으로 말한 예산(원). 없으면 0. */
export const saidBudget = (said) => {
  const amounts = String(said || "").split(BUDGET).slice(1).flatMap((after) => {
    const m = after.match(AMOUNT_RE);
    const value = m ? Number(m[1].replace(/,/g, "")) : 0;
    if (!value) return [];
    if (m[2] === WON) return [value];
    return m[2] === TEN_THOUSAND ? [value * 10000] : [];
  });
  return amounts.at(-1) || 0;
};

export const reportBudgetNote = ({ message, said }) => {
  const budget = contractFor({ request: message })?.id === "report" ? saidBudget(`${said}\n${message}`) : 0;
  if (!budget) return "";
  const won = `${budget.toLocaleString("en-US")}원`;
  return `이 일의 예산은 사용자가 말한 ${won}입니다. 실제로 쓴 돈을 적는 보고서면 정산에 예산(${won}), 집행액, 집행률(집행액 ÷ ${won}, 소수 첫째 자리까지 %), 잔액(${won} − 집행액)을 적으세요. 품의 금액이나 목표 금액은 예산이 아니니 그 차액은 「남은 예산」이라 하지 말고, 품의 금액이 있으면 「품의 금액 대비」 집행률(%)과 차액으로 한 줄 따로 적으세요.`;
};
