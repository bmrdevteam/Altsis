import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ChatInputBar from "layout/navbar/chatUi/ChatInputBar";
import { openMicrophone } from "./microphone";
import { beginTurn, loadVoice, TTurn } from "./voiceWorker";

jest.mock("./microphone", () => ({ makeContext: () => ({ state: "running", close: async () => {} }), openMicrophone: jest.fn() }));
jest.mock("./voiceWorker", () => ({ beginTurn: jest.fn(), loadVoice: jest.fn() }));
jest.mock("./voiceLib", () => ({ ...jest.requireActual("./voiceLib"), supportsVoice: () => true, isVoiceKept: async () => true }));

let turn: TTurn;
let change: (value: string) => void;
const onSend = jest.fn();
const Bar = ({ voice = "방 1", first = "" }: { voice?: string; first?: string }) => {
  const [value, setValue] = useState(first);
  change = setValue;
  return <ChatInputBar value={value} onChange={setValue} onSend={onSend} sendTitle="보내기" voice={voice} leftSlot={<button>첨부</button>} />;
};
const field = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const commit = (text: string) => act(() => turn.onEvents([{ type: "commit", words: [{ text, start: 0, end: 1 }] }]));
const partial = (text: string) => act(() => turn.onEvents([{ type: "partial", open: [], tail: [{ text, start: 0, end: 1 }] }]));

beforeEach(() => {
  jest.clearAllMocks();
  (openMicrophone as jest.Mock).mockResolvedValue({ close: jest.fn() });
  (loadVoice as jest.Mock).mockResolvedValue(undefined);
  (beginTurn as jest.Mock).mockImplementation((given: TTurn) => {
    turn = given;
    return { hear: jest.fn(), drop: jest.fn(), end: async () => {} };
  });
});

it("말은 쓰던 글 뒤에 이어지고, 마치면 사람이 고쳐 보낸다", async () => {
  render(<Bar first="선생님," />);
  await press("말로 쓰기");
  expect(screen.queryByRole("button", { name: "보내기" })).toBeNull();
  expect(screen.queryByText("첨부")).toBeNull();
  expect(field().readOnly).toBe(true);
  partial("내일");
  expect(field().value).toBe("선생님, 내일");
  commit("내일은");
  partial("쉽니다");
  expect(field().value).toBe("선생님, 내일은 쉽니다");
  commit("쉽니다.");
  await press("마침");
  expect(field().value).toBe("선생님, 내일은 쉽니다.");
  expect(field().readOnly).toBe(false);
  expect(screen.getByRole("button", { name: "보내기" })).toBeTruthy();
  expect(onSend).not.toHaveBeenCalled();
});

it("지우면 말하기 전의 글로 돌아간다", async () => {
  render(<Bar first="쓰던 글" />);
  await press("말로 쓰기");
  commit("잘못한 말");
  await press("지우기");
  expect(field().value).toBe("쓰던 글");
  expect(screen.getByRole("button", { name: "말로 쓰기" })).toBeTruthy();
});

it("말하는 사이 바깥에서 글을 바꾸면 그 글 뒤에 잇는다", async () => {
  render(<Bar />);
  await press("말로 쓰기");
  commit("앞의 말");
  act(() => change("고칠 메시지"));
  commit("덧붙임");
  expect(field().value).toBe("고칠 메시지 덧붙임");
});

it("대화가 바뀌면 말하던 것이 이어지지 않는다", async () => {
  const { rerender } = render(<Bar />);
  await press("말로 쓰기");
  rerender(<Bar voice="방 2" />);
  expect(screen.getByRole("button", { name: "말로 쓰기" })).toBeTruthy();
  expect(field().readOnly).toBe(false);
});

it("안 된 까닭을 닫아도 그때까지 말한 글은 남는다", async () => {
  render(<Bar />);
  await press("말로 쓰기");
  commit("여기까지");
  act(() => turn.onError("failed"));
  expect(screen.getByRole("alert").textContent).toBe("받아쓰지 못했어요");
  await press("닫기");
  expect(field().value).toBe("여기까지");
});

it("voice를 주지 않은 입력칸(활동의 챗봇)에는 마이크가 없다", () => {
  render(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} />);
  expect(screen.queryByRole("button", { name: "말로 쓰기" })).toBeNull();
});
