import { fireEvent, render, screen } from "@testing-library/react";
import BoardChatTile from "./BoardChatTile";

describe("BoardChatTile", () => {
  it("아이콘·표지가 없으면 보드 이름 첫 글자를 보여준다", () => {
    render(<BoardChatTile boardId="b1" boardName="수학 탐구" />);
    expect(screen.getByTestId("board-chat-tile")).toHaveTextContent("수");
  });

  it.each([["[3반] 공지", "3"], ["「수학」 탐구", "수"], ["🎉", "🎉"], ["", "#"]])("이름 %s은 %s로 보인다", (name, shown) => {
    render(<BoardChatTile boardId="b1" boardName={name} />);
    expect(screen.getByTestId("board-chat-tile")).toHaveTextContent(shown);
  });

  it("표지 이미지가 있으면 이미지를 쓴다", () => {
    render(<BoardChatTile boardId="b1" boardName="수학" coverImage="https://x/c.png" />);
    const tile = screen.getByTestId("board-chat-tile");
    expect(tile.tagName).toBe("IMG");
    expect(tile).toHaveAttribute("src", "https://x/c.png");
  });

  it("표지 이미지를 못 불러오면 첫 글자로 돌아간다", () => {
    render(<BoardChatTile boardId="b1" boardName="수학" coverImage="https://x/broken.png" />);
    fireEvent.error(screen.getByTestId("board-chat-tile"));
    expect(screen.getByTestId("board-chat-tile")).toHaveTextContent("수");
  });

  it("고른 아이콘이 표지 이미지보다 먼저다", () => {
    render(
      <BoardChatTile boardId="b1" boardName="수학" coverImage="https://x/c.png" chatIcon="school" />
    );
    const tile = screen.getByTestId("board-chat-tile");
    expect(tile.tagName).toBe("SPAN");
    expect(tile).not.toHaveTextContent("수");
  });
});
