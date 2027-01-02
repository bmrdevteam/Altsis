import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Deck } from "../deckBundle";
import DeckShow from "../DeckShow";
import type { TDeckEngine } from "../useDeck";

const deck = {
  slides: [0, 1].map((index) => ({ index, widthPx: 960, heightPx: 540, nodes: [] })),
  facts: () => ({ notes: "", turn: "none", links: [] }),
  title: () => "하천 조사",
} as unknown as Deck;
const engine = { DeckThumb: ({ slide }: { slide: { index: number } }) => <i data-testid="쪽">{slide.index + 1}</i> } as unknown as TDeckEngine;

/** 브라우저의 녹화기. 멈추면 한 조각을 준다 */
class Recorder {
  static isTypeSupported = (type: string) => type === "video/mp4";

  state = "inactive";

  ondataavailable: (event: { data: Blob }) => void = () => {};

  onstop: () => void = () => {};

  start() {
    this.state = "recording";
  }

  pause() {
    this.state = "paused";
  }

  resume() {
    this.state = "recording";
  }

  stop() {
    this.state = "inactive";
    this.ondataavailable({ data: new Blob(["영상"]) });
    this.onstop();
  }
}

const track = () => ({ stop: jest.fn() });
const streamOf = (tracks: ReturnType<typeof track>[]) => ({ getTracks: () => tracks, getAudioTracks: () => tracks, addTrack: jest.fn() });
const pen = new Proxy({ canvas: { width: 1280, height: 720 } } as Record<string, unknown>, { get: (held, key: string) => held[key] ?? jest.fn(), set: () => true });
const getUserMedia = jest.fn();
const sound = track();

beforeEach(() => {
  getUserMedia.mockReset().mockResolvedValue(streamOf([sound]));
  Object.assign(window, { MediaRecorder: Recorder });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  HTMLCanvasElement.prototype.captureStream = jest.fn(() => streamOf([track()])) as never;
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as never);
  URL.createObjectURL = jest.fn(() => "blob:영상");
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => {
  jest.restoreAllMocks();
  delete (window as { MediaRecorder?: unknown }).MediaRecorder;
  delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
  delete (navigator as { mediaDevices?: unknown }).mediaDevices;
});

const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const show = () => {
  const onClose = jest.fn();
  render(<DeckShow engine={engine} deck={deck} start={0} onClose={onClose} />);
  return onClose;
};
const record = async () => {
  await press("녹화");
  await press("시작");
};

test("마이크만 켜고 녹화해 마치면 영상을 보이고, 발표는 이어진다", async () => {
  const onClose = show();
  await record();
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(getUserMedia).toHaveBeenCalledWith({ audio: expect.anything() });
  await press("멈춤");
  await press("계속");
  await press("마침");
  expect(screen.getByRole("dialog", { name: "녹화한 발표" })).toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveValue("하천 조사 녹화");
  expect(onClose).not.toHaveBeenCalled();

  // 이름을 쓰는 동안 쪽이 넘어가지 않는다
  fireEvent.keyDown(screen.getByRole("textbox"), { key: " " });
  expect(screen.getByTestId("쪽")).toHaveTextContent("1");

  const ask = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  await press("버리기");
  expect(screen.getByRole("textbox")).toBeInTheDocument();
  await press("버리기");
  expect(ask).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test("녹화하다 발표를 끝내면 영상을 먼저 보이고, 내려받고 닫으면 발표가 끝난다", async () => {
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  const onClose = show();
  await record();
  await act(async () => void fireEvent.keyDown(window, { key: "Escape" }));
  expect(onClose).not.toHaveBeenCalled();
  await press("내려받기");
  expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe("하천 조사 녹화.mp4");
  await press("닫기");
  expect(onClose).toHaveBeenCalledWith(0);
});

test("마이크를 허용하지 않으면 까닭을 보이고 녹화하지 않는다", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  getUserMedia.mockRejectedValue(Object.assign(new Error(), { name: "NotAllowedError" }));
  show();
  await record();
  expect(screen.getByRole("alert")).toHaveTextContent("마이크를 허용해 주세요");
  expect(screen.queryByRole("button", { name: "마침" })).toBeNull();
});

test("고르는 창이 떠 있을 때 바탕을 누르면 창만 닫힌다", async () => {
  show();
  await press("녹화");
  await act(async () => void fireEvent.click(screen.getByRole("dialog", { name: "발표하기" })));
  expect(screen.queryByRole("button", { name: "시작" })).toBeNull();
  expect(screen.getByTestId("쪽")).toHaveTextContent("1");
});

test("얼굴을 켰다가 창을 닫으면 카메라가 꺼진다", async () => {
  const lens = track();
  getUserMedia.mockResolvedValue(streamOf([lens]));
  show();
  await press("녹화");
  await act(async () => void fireEvent.click(screen.getByRole("switch", { name: "얼굴" })));
  expect(screen.getByRole("button", { name: "얼굴 자리 옮기기" })).toBeInTheDocument();
  await press("녹화");
  expect(lens.stop).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "얼굴 자리 옮기기" })).toBeNull();
});
