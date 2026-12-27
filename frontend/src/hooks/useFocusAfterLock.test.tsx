import { render, screen } from "@testing-library/react";
import useFocusAfterLock from "./useFocusAfterLock";

const Screen = ({ locked }: { locked: boolean }) => {
  useFocusAfterLock(locked);
  return (
    <>
      <input aria-label="치던 칸" />
      <input aria-label="다른 칸" />
    </>
  );
};

test("잠그는 동안 잃은 초점을 풀릴 때 돌려주고, 다른 곳을 눌렀으면 두지 않는다", () => {
  const { rerender } = render(<Screen locked={false} />);
  const [mine, other] = screen.getAllByRole("textbox");
  mine.focus();
  rerender(<Screen locked />);
  mine.blur();
  rerender(<Screen locked={false} />);
  expect(mine).toHaveFocus();
  rerender(<Screen locked />);
  other.focus();
  rerender(<Screen locked={false} />);
  expect(other).toHaveFocus();
});
