import { fireEvent, render, screen } from "@testing-library/react";
import CropDialog from "./CropDialog";
import { dragCrop, WHOLE } from "./cropRect";

test("모서리를 끌면 두 변이, 가운데를 끌면 틀째 움직인다", () => {
  expect(dragCrop(WHOLE, "br", -0.25, -0.5)).toEqual({ l: 0, t: 0, r: 0.25, b: 0.5 });
  expect(dragCrop({ l: 0.25, t: 0, r: 0.25, b: 0 }, "", 0.5, 0.5)).toEqual({ l: 0.5, t: 0, r: 0, b: 0 });
});

test("그림 밖으로 나가지 않고, 다 잘라 내지도 않는다", () => {
  expect(dragCrop(WHOLE, "tl", -1, -1)).toEqual(WHOLE);
  expect(dragCrop({ ...WHOLE, r: 0.5 }, "l", 1, 0).l).toBeCloseTo(0.45);
});

test("화살표로 자르고, 원본대로 되돌린다", () => {
  const onPick = jest.fn();
  render(<CropDialog src="a.png" rect={{ ...WHOLE, t: 0.5 }} onPick={onPick} onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "원본대로" }));
  fireEvent.keyDown(screen.getByRole("button", { name: "왼쪽" }), { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "자르기" }));
  expect(onPick).toHaveBeenCalledWith({ l: 0.01, t: 0, r: 0, b: 0 });
});
