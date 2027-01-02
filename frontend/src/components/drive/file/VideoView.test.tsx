import { act, fireEvent, render, screen } from "@testing-library/react";
import { DriveAPI } from "hooks/useDriveAPI";
import VideoView from "./VideoView";

const sign = jest.spyOn(DriveAPI, "RSignedUrl");
const video = () => document.querySelector("video")!;
const open = async () => {
  await act(async () => void render(<VideoView id="영상" />));
};

beforeEach(() => {
  let count = 0;
  sign.mockReset().mockImplementation(async () => {
    count += 1;
    return `https://s3/${count}`;
  });
});

test("주소의 때가 지나 멈추면 새 주소로 보던 자리부터 잇는다", async () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(0);
  const play = jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  await open();
  expect(video()).toHaveAttribute("src", "https://s3/1");
  Object.defineProperty(video(), "duration", { configurable: true, value: 600 });
  Object.defineProperty(video(), "paused", { configurable: true, value: false });
  video().currentTime = 400;
  now.mockReturnValue(6 * 60 * 1000);
  await act(async () => void fireEvent.error(video()));
  expect(video()).toHaveAttribute("src", "https://s3/2");
  video().currentTime = 0;
  fireEvent.loadedMetadata(video());
  expect(video().currentTime).toBe(400);
  expect(play).toHaveBeenCalledTimes(1);
  now.mockRestore();
  play.mockRestore();
});

test("열자마자 멈추는 영상은 되풀이해 받지 않고 알린다", async () => {
  await open();
  await act(async () => void fireEvent.error(video()));
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(sign).toHaveBeenCalledTimes(1);
  await act(async () => void fireEvent.click(screen.getByRole("button")));
  expect(video()).toHaveAttribute("src", "https://s3/2");
});
