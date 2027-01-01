import { fireEvent, render, screen } from "@testing-library/react";
import useEscapeLayer from "components/popup/useEscapeLayer";
import useOutsideClick from "hooks/useOutsideClick";

const closeWindow = jest.fn();
const Screen = () => {
  useEscapeLayer(closeWindow); // 메뉴를 담은 창
  const { active, RefObject, handleOnClick } = useOutsideClick();
  return (
    <div ref={RefObject}>
      <button onClick={handleOnClick}>더보기</button>
      {active && <p>메뉴</p>}
    </div>
  );
};

test("펼친 메뉴는 Esc로 닫히고, 그다음 Esc에 창이 닫힌다", () => {
  render(<Screen />);
  fireEvent.click(screen.getByText("더보기"));
  expect(screen.getByText("메뉴")).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByText("메뉴")).toBeNull();
  expect(closeWindow).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(closeWindow).toHaveBeenCalledTimes(1);
});
