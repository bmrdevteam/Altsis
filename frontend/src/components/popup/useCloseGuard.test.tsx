/** 쓰는 창: 고친 것이 있을 때만, 어느 길로 닫아도 묻는다. */
import { useEffect, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import Popup from "./Popup";
import useCloseGuard from "./useCloseGuard";

const setOpen = jest.fn();
const Form = () => {
  const [name, setName] = useState("이름");
  const [day, setDay] = useState("");
  const { close } = useCloseGuard(setOpen, () => ({ name, day }));
  useEffect(() => setDay("2026-12-31"), []); // 열면서 채우는 값
  return (
    <Popup title="고치기" setState={close} closeBtn headActions={<button onClick={close}>취소</button>}>
      <input aria-label="이름" value={name} onChange={(e) => setName(e.target.value)} />
    </Popup>
  );
};
const write = (value: string) => fireEvent.change(screen.getByLabelText("이름"), { target: { value } });
const ways: [string, () => void][] = [
  ["Esc", () => fireEvent.keyDown(window, { key: "Escape" })],
  ["X", () => fireEvent.click(screen.getByRole("button", { name: "닫기" }))],
  ["취소", () => fireEvent.click(screen.getByText("취소"))],
];

describe.each(ways)("%s로 닫기", (_name, leave) => {
  test("고친 것이 없으면 그냥 닫는다", () => {
    const ask = jest.spyOn(window, "confirm");
    render(<Form />);
    leave();
    expect(ask).not.toHaveBeenCalled();
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  test("고친 것이 있으면 묻고, 남기로 하면 글이 그대로 있다", () => {
    const ask = jest.spyOn(window, "confirm").mockReturnValue(false);
    render(<Form />);
    write("새 이름");
    leave();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(setOpen).not.toHaveBeenCalled();
    expect(screen.getByLabelText("이름")).toHaveValue("새 이름");
    ask.mockReturnValue(true);
    leave();
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  test("고쳤다가 되돌렸으면 묻지 않는다", () => {
    const ask = jest.spyOn(window, "confirm");
    render(<Form />);
    write("새 이름");
    write("이름");
    leave();
    expect(ask).not.toHaveBeenCalled();
  });
});
