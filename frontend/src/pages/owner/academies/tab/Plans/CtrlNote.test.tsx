/** CTRL 카드 설명: 단가의 구성, 저장된 옛 단가, 한도 80%·100% 안내. */
import { render, screen } from "@testing-library/react";
import i18n from "i18n";
import type { TAcademyPlans } from "types/academies";
import CtrlNote from "./CtrlNote";

const ko = i18n.getFixedT("ko");
const plans = (unitPrice: number) => ({ ctrl: { enabled: true, tokenLimit: 1000, usedTokens: 0, unitPrice } } as TAcademyPlans);

test("새 기본 단가는 구성을, 옛 단가는 새 기본 단가를 알린다", () => {
  const { rerender } = render(<CtrlNote plans={plans(15000)} usedTokens={0} showPrice />);
  expect(screen.getByText("10,000 Alt당 15,000원 = AI 비용 10,000원 + 서비스 이용 비용 5,000원")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
  rerender(<CtrlNote plans={plans(10000)} usedTokens={0} showPrice />);
  expect(screen.getByText(ko("owner:plans.ctrl.otherPrice", { price: "15,000원" }))).toBeTruthy();
  rerender(<CtrlNote plans={plans(15000)} usedTokens={0} showPrice={false} />);
  expect(screen.queryByText(/서비스 이용 비용/)).toBeNull();
});

test("80%와 100%에서 다른 말을 한다", () => {
  const { rerender } = render(<CtrlNote plans={plans(15000)} usedTokens={800} showPrice />);
  expect(screen.getByRole("status").textContent).toBe(ko("owner:plans.ctrl.warn"));
  rerender(<CtrlNote plans={plans(15000)} usedTokens={1000} showPrice />);
  expect(screen.getByRole("status").textContent).toBe(ko("owner:plans.ctrl.spent"));
});
