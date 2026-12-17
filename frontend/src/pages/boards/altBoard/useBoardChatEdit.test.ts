import { act, renderHook } from "@testing-library/react";
import { TChatMessage } from "types/chat";
import { useBoardChatEdit } from "./useBoardChatEdit";

const mockUpdate = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ BoardChatAPI: { UBoardChatMessage: mockUpdate } }),
}));

const original = {
  _id: "m1",
  content: "회의는 3시",
  messageType: "text",
} as TChatMessage;

const setup = (initialInput = "쓰던 글") => {
  let input = initialInput;
  const setInput = jest.fn((value: string) => {
    input = value;
  });
  const setMessages = jest.fn();
  const onNoticeChange = jest.fn();
  const hook = renderHook(
    ({ text }) =>
      useBoardChatEdit({
        boardId: "b1",
        roomId: "r1",
        input: text,
        setInput,
        setMessages,
        onNoticeChange,
        focusInput: jest.fn(),
      }),
    { initialProps: { text: input } },
  );
  const sync = () => hook.rerender({ text: input });
  return {
    hook,
    setInput,
    setMessages,
    onNoticeChange,
    sync,
    type: (v: string) => {
      input = v;
      sync();
    },
  };
};

beforeEach(() => mockUpdate.mockReset());

test("puts the message in the input and restores the draft on cancel", () => {
  const { hook, setInput, sync } = setup();
  act(() => hook.result.current.start(original));
  sync();
  expect(hook.result.current.editing?._id).toBe("m1");
  expect(setInput).toHaveBeenLastCalledWith("회의는 3시");

  act(() => hook.result.current.cancel());
  expect(hook.result.current.editing).toBeNull();
  expect(setInput).toHaveBeenLastCalledWith("쓰던 글");
});

test("saves the new body, updates the list and passes on a changed notice", async () => {
  mockUpdate.mockResolvedValue({
    message: {
      ...original,
      content: "회의는 4시",
      isEdited: true,
      editedAt: "t",
    },
    notice: { message: "m1", content: "회의는 4시" },
  });
  const { hook, setMessages, onNoticeChange, setInput, type, sync } = setup();
  act(() => hook.result.current.start(original));
  sync();
  type("회의는 4시 ");

  let done = false;
  await act(async () => {
    done = await hook.result.current.submit();
  });

  expect(done).toBe(true);
  expect(mockUpdate).toHaveBeenCalledWith({
    params: { boardId: "b1", roomId: "r1", messageId: "m1" },
    data: { content: "회의는 4시" },
  });
  const patch = setMessages.mock.calls[0][0];
  expect(patch([original])[0]).toMatchObject({
    content: "회의는 4시",
    isEdited: true,
  });
  expect(onNoticeChange).toHaveBeenCalledWith({
    message: "m1",
    content: "회의는 4시",
  });
  expect(setInput).toHaveBeenLastCalledWith("쓰던 글");
  expect(hook.result.current.editing).toBeNull();
});

test("does not call the server when nothing changed", async () => {
  const { hook, sync } = setup("");
  act(() => hook.result.current.start(original));
  sync();
  await act(async () => {
    await hook.result.current.submit();
  });
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(hook.result.current.editing).toBeNull();
});

test("uses the given save (DM·그룹 채팅) instead of the board API", async () => {
  const save = jest.fn().mockResolvedValue({
    message: { ...original, content: "회의는 5시", isEdited: true, editedAt: "t" },
  });
  let input = "";
  const setMessages = jest.fn();
  const hook = renderHook(
    ({ text }) =>
      useBoardChatEdit({
        roomId: "dm1",
        input: text,
        setInput: (v: string) => {
          input = v;
        },
        setMessages,
        focusInput: jest.fn(),
        save,
      }),
    { initialProps: { text: input } },
  );
  act(() => hook.result.current.start(original));
  hook.rerender({ text: "회의는 5시" });
  await act(async () => {
    await hook.result.current.submit();
  });
  expect(save).toHaveBeenCalledWith("m1", "회의는 5시");
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(setMessages.mock.calls[0][0]([original])[0].content).toBe("회의는 5시");
});
