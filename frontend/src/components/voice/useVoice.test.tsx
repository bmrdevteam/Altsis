/** 마이크와 일꾼은 흉내 낸다. 둘을 진짜로 돌리는 것은 브라우저에서만 된다. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { openMicrophone } from "./microphone";
import useVoice from "./useVoice";
import { isVoiceKept } from "./voiceLib";
import { beginTurn, loadVoice, TTurn } from "./voiceWorker";

jest.mock("./microphone", () => ({ makeContext: () => ({ state: "running", close: async () => {} }), openMicrophone: jest.fn() }));
jest.mock("./voiceWorker", () => ({ beginTurn: jest.fn(), loadVoice: jest.fn() }));
jest.mock("./voiceLib", () => ({ ...jest.requireActual("./voiceLib"), isVoiceKept: jest.fn() }));

const close = jest.fn();
let turn: TTurn;
let end: () => void;
const drop = jest.fn();
const commit = (text: string, start = 0) => turn.onEvents([{ type: "commit", words: [{ text, start, end: start + 1 }] }]);

beforeEach(() => {
  jest.clearAllMocks();
  (openMicrophone as jest.Mock).mockResolvedValue({ close });
  (loadVoice as jest.Mock).mockResolvedValue(undefined);
  (isVoiceKept as jest.Mock).mockResolvedValue(true);
  (beginTurn as jest.Mock).mockImplementation((given: TTurn) => {
    turn = given;
    return { hear: jest.fn(), drop, end: () => new Promise<void>((resolve) => { end = resolve; }) };
  });
});

const open = async () => {
  const onPieces = jest.fn();
  const onPartial = jest.fn();
  const view = renderHook(() => useVoice({ onPieces, onPartial }));
  await act(() => view.result.current.start());
  return { ...view, onPieces, onPartial };
};

it("들은 말을 넘기고, 마치면 남은 말까지 기다린다", async () => {
  const { result, onPieces, onPartial } = await open();
  expect(result.current.phase).toBe("live");
  act(() => turn.onEvents([{ type: "partial", open: [{ text: "안", start: 0, end: 1 }], tail: [{ text: "녕", start: 1, end: 2, join: true }] }]));
  expect(onPartial).toHaveBeenLastCalledWith("안녕");
  act(() => void result.current.finish());
  expect(close).toHaveBeenCalled();
  expect(result.current.phase).toBe("ending");
  act(() => commit("안녕하세요."));
  expect(onPieces).toHaveBeenCalledWith([{ text: "안녕하세요.", join: false, paragraph: false }]);
  await act(async () => end());
  expect(onPartial).toHaveBeenLastCalledWith("");
  expect(result.current.phase).toBe("done");
});

it("멈췄다 이어 말하면 새 문단으로 시작한다", async () => {
  const { result, onPieces } = await open();
  act(() => commit("정합니다."));
  act(() => void result.current.pause());
  await act(async () => end());
  expect(result.current.phase).toBe("paused");
  await act(() => result.current.start());
  act(() => commit("다음은"));
  expect(onPieces).toHaveBeenLastCalledWith([{ text: "다음은", join: false, paragraph: true }]);
});

it("마이크를 막으면 파일을 받지 않고 까닭을 말한다", async () => {
  (openMicrophone as jest.Mock).mockRejectedValue(new Error("denied"));
  const { result } = await open();
  expect(result.current).toMatchObject({ phase: "idle", error: "denied" });
  expect(loadVoice).not.toHaveBeenCalled();
});

it("처음 받는 동안에는 듣지 않고, 그만두면 마이크를 놓는다", async () => {
  (isVoiceKept as jest.Mock).mockResolvedValue(false);
  (loadVoice as jest.Mock).mockReturnValue(new Promise(() => {}));
  const { result } = renderHook(() => useVoice({ onPieces: jest.fn(), onPartial: jest.fn() }));
  act(() => void result.current.start());
  await waitFor(() => expect(result.current.downloading).toBe(true));
  expect(beginTurn).not.toHaveBeenCalled();
  await act(() => result.current.finish());
  expect(close).toHaveBeenCalled();
  expect(result.current.phase).toBe("idle");
});

it("다른 자리에서 시작하면 앞의 것을 마친다", async () => {
  const first = await open();
  const finishFirst = () => end();
  const second = renderHook(() => useVoice({ onPieces: jest.fn(), onPartial: jest.fn() }));
  await act(() => second.result.current.start());
  await act(async () => finishFirst());
  expect(second.result.current.phase).toBe("live");
  expect(first.result.current.phase).not.toBe("live");
});

it("화면이 사라지면 마이크를 놓고 남은 말을 버린다", async () => {
  const { unmount } = await open();
  unmount();
  expect(close).toHaveBeenCalled();
  expect(drop).toHaveBeenCalled();
});
