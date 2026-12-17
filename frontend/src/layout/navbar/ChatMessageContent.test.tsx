import { render } from "@testing-library/react";
import { TChatMessage } from "types/chat";
import ChatMessageContent from "./ChatMessageContent";

const msg = (content: string, extra: Partial<TChatMessage> = {}) =>
  ({
    _id: "m1",
    room: "r1",
    sender: "u1",
    senderId: "u1",
    senderName: "가",
    content,
    messageType: "text",
    readBy: [],
    isDeleted: false,
    createdAt: "2026-12-17T00:00:00Z",
    updatedAt: "2026-12-17T00:00:00Z",
    ...extra,
  } as unknown as TChatMessage);

describe("ChatMessageContent 멘션 칩·수정됨 표시", () => {
  it("멤버 이름의 @멘션만 칩으로 칠하고, 긴 이름을 먼저 맞춘다", () => {
    const { container } = render(
      <ChatMessageContent
        message={msg("@김철수님 확인 부탁, @김철 그리고 @없는사람")}
        mentionNames={["김철", "김철수"]}
      />
    );
    const chips = Array.from(container.querySelectorAll("span")).filter(
      (el) => el.className.includes("mention_chip")
    );
    expect(chips.map((c) => c.textContent)).toEqual(["@김철수", "@김철"]);
  });

  it("이름 뒤에 글자가 붙어 있으면 칩으로 보지 않는다", () => {
    const { container } = render(
      <ChatMessageContent message={msg("@김철호 안녕")} mentionNames={["김철"]} />
    );
    expect(container.querySelector('[class*="mention_chip"]')).toBeNull();
  });

  it("showEditedMark가 false면 본문 끝 (수정됨)을 뺀다", () => {
    const edited = msg("고친 글", { isEdited: true });
    const { container, rerender } = render(<ChatMessageContent message={edited} />);
    expect(container.textContent).toContain("(수정됨)");
    rerender(<ChatMessageContent message={edited} showEditedMark={false} />);
    expect(container.textContent).not.toContain("(수정됨)");
  });
});
