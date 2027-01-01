/** 문서 댓글: 답글·수정·삭제는 키보드로 누르는 단추이고, 바꾼 글은 다시 읽기를 기다리지 않고 바로 보인다. */
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { TComment } from "types/comment";
import PostComments from "./PostComments";

const mockApi = { CComment: jest.fn(), UComment: jest.fn(), DComment: jest.fn() };
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ CommentAPI: mockApi }), ALERT_ERROR: jest.fn() }));

const comment = (over: Partial<TComment>): TComment => ({
  _id: "c1", post: "p1", author: "u1", authorId: "kim", authorName: "김교사", content: "옛 글", isActive: true, createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "", ...over,
});
const reload = jest.fn();
const Screen = ({ userId = "u1" }) => {
  const [comments, setComments] = useState([comment({})]);
  return <PostComments postId="p1" comments={comments} currentUserId={userId} isManager={false} onComments={setComments} onReload={reload} />;
};
const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

test("「답글」을 누르면 쓰는 칸으로 가고, 등록한 답글이 보이는 자리까지 민다", async () => {
  const scroll = jest.fn();
  Element.prototype.scrollIntoView = scroll;
  render(<Screen />);
  await click("답글");
  const input = screen.getByRole("textbox", { name: "답글" });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "새 답글" } });
  mockApi.CComment.mockResolvedValue({ comment: comment({ _id: "c2", content: "새 답글", parentComment: "c1" }) });
  await click("등록");
  expect(mockApi.CComment).toHaveBeenCalledWith({ data: { post: "p1", content: "새 답글", parentComment: "c1" } });
  expect(screen.getByText("새 답글")).toBeInTheDocument();
  expect(scroll.mock.instances[0]).toContainElement(screen.getByText("새 답글"));
  expect(screen.getByRole("textbox", { name: "댓글" })).toHaveValue("");
});

test("고친 댓글은 바로 새 글로 보이고, 남의 댓글에는 수정·삭제가 없다", async () => {
  const { unmount } = render(<Screen />);
  await click("수정");
  fireEvent.change(screen.getByDisplayValue("옛 글"), { target: { value: "새 글" } });
  mockApi.UComment.mockResolvedValue({ comment: comment({ content: "새 글" }) });
  await click("저장");
  expect(screen.queryByText("옛 글")).toBeNull();
  expect(screen.getByText("새 글")).toBeInTheDocument();
  expect(reload).toHaveBeenCalled();
  unmount();
  render(<Screen userId="u2" />);
  expect(screen.queryByRole("button", { name: "수정" })).toBeNull();
  expect(screen.queryByRole("button", { name: "삭제" })).toBeNull();
});
