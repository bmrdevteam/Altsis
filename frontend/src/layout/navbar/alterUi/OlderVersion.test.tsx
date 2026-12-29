import { render, screen } from "@testing-library/react";
import type { ChatMessage } from "./chatMessage";
import OlderVersion, { allRevisedLater, OlderCard } from "./OlderVersion";
import type { TAlterDocumentDraftResult, TAlterDraftResult } from "./types";

const doc = (title: string, kind = "document") => ({ kind, title, content: "본문" } as unknown as TAlterDraftResult);
const answer = (draft: TAlterDraftResult | null, role = "assistant") => ({ id: "m", role, content: "", draft } as unknown as ChatMessage);

describe("고친 판이 나온 앞 문서 카드", () => {
  test("같은 이름의 문서가 뒤에 있을 때만 앞 판이다", () => {
    expect(allRevisedLater(doc("운영 계획"), [answer(null), answer(doc("운영 계획"))])).toBe(true);
    expect(allRevisedLater(doc("운영 계획"), [answer(doc("학부모 안내문"))])).toBe(false);
    expect(allRevisedLater(doc("운영 계획"), [answer(doc("운영 계획", "activity"))])).toBe(false);
    expect(allRevisedLater(doc(""), [answer(doc(""))])).toBe(false);
    expect(allRevisedLater(null, [answer(doc("운영 계획"))])).toBe(false);
  });
  test("앞 판은 한 줄로 접고 펼쳐 볼 수 있다. 지금 판은 그대로다", () => {
    const { container, rerender } = render(<OlderVersion draft={doc("운영 계획")} later={[answer(doc("운영 계획"))]}>카드</OlderVersion>);
    expect(container.querySelector("details")).not.toHaveAttribute("open");
    expect(screen.getByText(/운영 계획/)).toBeInTheDocument();
    rerender(<OlderVersion draft={doc("운영 계획")} later={[]}>카드</OlderVersion>);
    expect(container.querySelector("details")).toBeNull();
  });
  test("고치며 이름이 바뀐 문서도 앞 판을 접는다", () => {
    const next = { ...doc("토론 수업안 - 교복"), revises: "토론 수업안 - 매점" } as TAlterDraftResult;
    expect(allRevisedLater(doc("토론 수업안 - 매점"), [answer(next)])).toBe(true);
  });
  test("함께 만든 문서 가운데 고친 것만 접는다", () => {
    const [sheet, quiz] = [doc("활동지"), doc("형성평가")] as TAlterDocumentDraftResult[];
    const both = { ...quiz, earlier: [sheet] } as TAlterDraftResult;
    const cards = [sheet, quiz].map((one) => <OlderCard key={one.title} doc={one}>{`${one.title} 카드`}</OlderCard>);
    const { container, rerender } = render(<OlderVersion draft={both} later={[answer(quiz)]}>{cards}</OlderVersion>);
    expect(container.querySelectorAll("details")).toHaveLength(1);
    expect(screen.getByText(/활동지 카드/).closest("details")).toBeNull();
    expect(screen.getByText(/형성평가 카드/).closest("details")).not.toBeNull();
    rerender(<OlderVersion draft={both} later={[answer(both)]}>{cards}</OlderVersion>);
    expect(container.querySelectorAll("details")).toHaveLength(1);
  });
});
