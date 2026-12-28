import { render, screen } from "@testing-library/react";
import type { ChatMessage } from "./chatMessage";
import OlderVersion, { revisedLater } from "./OlderVersion";
import type { TAlterDraftResult } from "./types";

const doc = (title: string, kind = "document") => ({ kind, title, content: "본문" } as unknown as TAlterDraftResult);
const answer = (draft: TAlterDraftResult | null, role = "assistant") => ({ id: "m", role, content: "", draft } as unknown as ChatMessage);

describe("고친 판이 나온 앞 문서 카드", () => {
  test("같은 이름의 문서가 뒤에 있을 때만 앞 판이다", () => {
    expect(revisedLater(doc("운영 계획"), [answer(null), answer(doc("운영 계획"))])).toBe(true);
    expect(revisedLater(doc("운영 계획"), [answer(doc("학부모 안내문"))])).toBe(false);
    expect(revisedLater(doc("운영 계획"), [answer(doc("운영 계획", "activity"))])).toBe(false);
    expect(revisedLater(doc(""), [answer(doc(""))])).toBe(false);
    expect(revisedLater(null, [answer(doc("운영 계획"))])).toBe(false);
  });
  test("앞 판은 한 줄로 접고 펼쳐 볼 수 있다. 지금 판은 그대로다", () => {
    const { container, rerender } = render(<OlderVersion draft={doc("운영 계획")} later={[answer(doc("운영 계획"))]}>카드</OlderVersion>);
    expect(container.querySelector("details")).not.toHaveAttribute("open");
    expect(screen.getByText(/운영 계획/)).toBeInTheDocument();
    rerender(<OlderVersion draft={doc("운영 계획")} later={[]}>카드</OlderVersion>);
    expect(container.querySelector("details")).toBeNull();
  });
});
