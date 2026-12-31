import { fireEvent, render, screen } from "@testing-library/react";
import { ComponentProps } from "react";
import { TBoard } from "types/board";
import BoardChatMemberSidebar from "./BoardChatMemberSidebar";

const props = (extra: Partial<ComponentProps<typeof BoardChatMemberSidebar>> = {}) => ({
  members: [
    { user: "me", userId: "me01", userName: "나" },
    { user: "a", userId: "a01", userName: "김별" },
  ],
  board: { _id: "b1" } as unknown as TBoard,
  rooms: [],
  myUserId: "me",
  directChats: { unread: { a: 3 }, openUser: null },
  canManageRooms: false,
  onSelectRoom: jest.fn(),
  onCreateRoom: jest.fn(),
  onDMClick: jest.fn(),
  ...extra,
});

describe("보드 채팅 멤버 목록", () => {
  it("멤버 옆에 1:1 안 읽은 수를 보이고, 누르면 그 사람을 넘긴다", () => {
    const given = props();
    render(<BoardChatMemberSidebar {...given} docked />);
    fireEvent.click(screen.getByTitle("김별에게 메시지"));
    expect(given.onDMClick).toHaveBeenCalledWith(expect.objectContaining({ user: "a" }));
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.queryByTitle("나에게 메시지")).toBeNull();
  });

  it("휴대폰처럼 멤버가 접혀 있으면 제목 옆에 합을 보인다", () => {
    render(<BoardChatMemberSidebar {...props()} />);
    expect(screen.queryByText("김별")).toBeNull();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("1:1을 쓸 수 없는 학부모에게는 이름만 보인다", () => {
    render(<BoardChatMemberSidebar {...props({ onDMClick: undefined })} docked />);
    expect(screen.getByText("김별")).toBeTruthy();
    expect(screen.queryByTitle("김별에게 메시지")).toBeNull();
    expect(screen.queryByText("3")).toBeNull();
  });
});
