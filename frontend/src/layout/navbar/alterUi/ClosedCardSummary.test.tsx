import i18n from "i18n";
import { render } from "@testing-library/react";
import ClosedCardSummary, { closedCardShowsTable } from "./ClosedCardSummary";
import type { AlterConfirmationCard } from "./confirmationCard";

jest.mock("components/markdown", () => ({ MarkdownViewer: ({ content }: { content: string }) => <div>{content}</div> }));

/**
 * 취소·만료된 카드에 남는 내용. 한국어 화면은 요약 글 그대로이고, 영어 화면은 요약을 옮기지 못한 카드에 표가 있으면 제목과 표를 보인다.
 */
const HANGUL = /\p{Script=Hangul}/u;
const card: AlterConfirmationCard = {
  id: "c1", stage: "before_write", skillId: "create_calendar_event", title: "create_calendar_event", status: "cancelled",
  summary: "「학부모 상담」 일정을 12월 24일(목) 15:00에 만듭니다. 같은 시간에 「교무 회의」가 있습니다.",
  details: [{ fields: [{ label: "제목", value: "학부모 상담"}] }],
};

describe("닫힌 카드의 요약", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 요약 글 그대로다(표가 있어도)", () => {
    expect(closedCardShowsTable(card)).toBe(false);
    const { container } = render(<ClosedCardSummary card={card} summary={card.summary} />);
    expect(container.textContent).toBe(card.summary);
    expect(container.querySelector("table")).toBeNull();
  });

  test("영어 화면: 요약을 옮기지 못한 카드에 표가 있으면 요약 대신 제목과 표를 보인다", async () => {
    await i18n.changeLanguage("en");
    expect(closedCardShowsTable(card)).toBe(true);
    const { container } = render(<ClosedCardSummary card={card} summary="(요약)" />);
    expect(container.querySelector("table")).not.toBeNull();
    expect(container.textContent).toContain("학부모 상담");
    expect(container.textContent).not.toContain("만듭니다");
    expect(HANGUL.test(container.querySelector("th")?.textContent || "")).toBe(false);
    expect(HANGUL.test(container.querySelector("[data-closed-card] > div")?.textContent || "")).toBe(false);
  });

  test("영어 화면: 표가 없는 카드, 요약이 다 옮겨지는 카드, 답 본문에 이미 있는 요약(빈 값)은 지금처럼", async () => {
    await i18n.changeLanguage("en");
    expect(closedCardShowsTable({ ...card, details: [] })).toBe(false);
    expect(closedCardShowsTable({ ...card, i18n: { summary: { key: "say.result.saved", params: { tool: "create_calendar_event" } } } })).toBe(false);
    const { container } = render(<ClosedCardSummary card={card} summary="" />);
    expect(container.textContent).toBe("");
  });
});
