import { fireEvent, render, screen } from "@testing-library/react";
import "i18n";
import EmbedDialog from "./EmbedDialog";

const box = () => screen.getByRole("textbox", { name: "주소나 장소 이름" });
const press = (name: string) => {
  // 단추를 누르면 칸이 먼저 떠난다
  fireEvent.blur(box());
  fireEvent.click(screen.getByRole("button", { name }));
};

it("「미리보기」를 눌러 보고 나서 끼운다", () => {
  const onPick = jest.fn();
  const onClose = jest.fn();
  render(<EmbedDialog kind="map" onPick={onPick} onClose={onClose} />);
  fireEvent.change(box(), { target: { value: "서울시청" } });

  press("미리보기");
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.getByTitle("지도")).toHaveAttribute("src", expect.stringContaining(encodeURIComponent("서울시청")));

  press("삽입");
  expect(onPick).toHaveBeenCalledWith(expect.stringContaining("서울시청"));
  expect(onClose).toHaveBeenCalled();
});
