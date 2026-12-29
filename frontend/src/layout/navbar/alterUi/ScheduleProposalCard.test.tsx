import i18n from "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import ScheduleProposalCard from "./ScheduleProposalCard";

const proposal = { id: "p1", action: "create" as const, title: "주간 회의 알림", prompt: "회의 안건을 정리해 줘", schedule: { kind: "weekly", time: "09:00", weekdays: [1] } };

describe("되풀이 알림(루틴) 제안 카드", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  it("누르기 전에는 저장·취소 단추가 있다", () => {
    const onConfirm = jest.fn();
    const onDismiss = jest.fn();
    render(<ScheduleProposalCard proposal={proposal} onConfirm={onConfirm} onDismiss={onDismiss} />);
    expect(screen.getByText("주간 회의 알림")).toBeTruthy();
    fireEvent.click(screen.getByText(i18n.t("alter:schedule.save")));
    fireEvent.click(screen.getByRole("button", { name: i18n.t("alter:ui.cancel") }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("취소한 카드는 사라지지 않고 무엇을 취소했는지 남긴다(단추는 없다)", async () => {
    const { container } = render(<ScheduleProposalCard proposal={proposal} dismissed onConfirm={jest.fn()} onDismiss={jest.fn()} />);
    expect(container.querySelector('[data-schedule-card="dismissed"]')?.textContent).toContain("취소해서 아래 내용은 반영되지 않았어요.");
    expect(container.textContent).toContain("주간 회의 알림");
    expect(container.querySelector("button")).toBeNull();
    await i18n.changeLanguage("en");
    const en = render(<ScheduleProposalCard proposal={proposal} dismissed onConfirm={jest.fn()} onDismiss={jest.fn()} />);
    expect(en.container.textContent).toContain(i18n.t("alter:card.cancelledUnapplied"));
    expect(/[가-힣]/.test(en.container.textContent?.replace("주간 회의 알림", "") || "")).toBe(false);
  });

  it("저장한 카드는 저장했다는 글이 남는다", () => {
    render(<ScheduleProposalCard proposal={proposal} saved onConfirm={jest.fn()} onDismiss={jest.fn()} />);
    expect(document.body.textContent).toContain(i18n.t("alter:schedule.saved"));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
