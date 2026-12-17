import { render, screen } from "@testing-library/react";
import { TChatMessage } from "types/chat";
import { mentionNameAt } from "pages/boards/altBoard/boardChatWorkspace";
import ChatMessageContent from "./ChatMessageContent";

const members = (names: string[]) => (text: string, at: number) =>
  mentionNameAt(text, at, names);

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
    render(
      <ChatMessageContent
        message={msg("@김철수님 확인 부탁, @김철 그리고 @없는사람")}
        mentionAt={members(["김철", "김철수"])}
      />
    );
    expect(screen.getByText("@김철수").className).toContain("mention_chip");
    expect(screen.getByText("@김철").className).toContain("mention_chip");
    expect(screen.queryByText("@없는사람")).toBeNull();
  });

  it("이름 뒤에 글자가 붙어 있으면 칩으로 보지 않는다", () => {
    render(<ChatMessageContent message={msg("@김철호 안녕")} mentionAt={members(["김철"])} />);
    expect(screen.queryByText("@김철")).toBeNull();
  });

  it("showEditedMark가 false면 본문 끝 (수정됨)을 뺀다", () => {
    const edited = msg("고친 글", { isEdited: true });
    const { rerender } = render(<ChatMessageContent message={edited} />);
    expect(screen.getByText("(수정됨)")).toBeInTheDocument();
    rerender(<ChatMessageContent message={edited} showEditedMark={false} />);
    expect(screen.queryByText("(수정됨)")).toBeNull();
  });
});
