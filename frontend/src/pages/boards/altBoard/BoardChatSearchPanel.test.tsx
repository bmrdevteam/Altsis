import { fireEvent, render, screen } from "@testing-library/react";
import type { TChatMessage } from "types/chat";
import BoardChatSearchPanel from "./BoardChatSearchPanel";

const message = (over: Partial<TChatMessage>) => ({ _id: "m1", content: "회의는 3시", senderName: "남구름", createdAt: "2026-12-30T01:00:00Z", ...over }) as TChatMessage;
const mockSearch = jest.fn();
jest.mock("hooks/useAPIv2", () => () => ({ BoardChatAPI: { RBoardChatMessages: mockSearch } }));

test("찾은 뒤 고치거나 지운 글이 결과에도 비친다", async () => {
  mockSearch.mockResolvedValue({ messages: [message({}), message({ _id: "m2", content: "회의 자료" })] });
  const panel = (messages: TChatMessage[]) => <BoardChatSearchPanel boardId="b1" roomId="r1" messages={messages} onJump={jest.fn()} onClose={jest.fn()} />;
  const { rerender } = render(panel([]));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "회의" } });
  fireEvent.submit(screen.getByRole("searchbox"));
  expect(await screen.findByText("회의는 3시")).toBeInTheDocument();
  rerender(panel([message({ content: "회의는 4시" }), message({ _id: "m2", isDeleted: true })]));
  expect(screen.getByText("회의는 4시")).toBeInTheDocument();
  expect(screen.queryByText("회의는 3시")).toBeNull();
  expect(screen.queryByText("회의 자료")).toBeNull();
});
