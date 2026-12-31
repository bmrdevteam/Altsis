import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useFollowScroll } from "./useFollowScroll";

let follow: () => void;
const jump = { current: false };
const Box = ({ count, own = false, steps = 0 }: { count: number; own?: boolean; steps?: number }) => {
  const endRef = useRef<HTMLDivElement>(null);
  const view = useFollowScroll({ endRef, jumpRef: jump, count, steps, working: true, own, card: "" });
  follow = view.follow;
  return (
    <div ref={view.scrollerRef} data-testid="box">
      <div ref={endRef} />
    </div>
  );
};

/** jsdom은 크기를 재지 않으므로 상자의 크기를 정해 준다. */
const box = (height: number) => {
  const el = screen.getByTestId("box");
  Object.defineProperty(el, "clientHeight", { value: 400, configurable: true });
  Object.defineProperty(el, "scrollHeight", { value: height, configurable: true });
  return el;
};
const scrollTo = (el: HTMLElement, top: number) =>
  act(() => {
    el.scrollTop = top;
    el.dispatchEvent(new Event("scroll"));
  });

describe("대화 따라 내려가기", () => {
  const pulled = jest.fn();
  beforeEach(() => {
    pulled.mockReset();
    Element.prototype.scrollIntoView = pulled;
  });

  it("맨 아래를 보고 있으면 글이 자라는 대로 따라간다", () => {
    render(<Box count={1} />);
    const el = box(1000);
    scrollTo(el, 600);
    box(1200);
    follow();
    expect(el.scrollTop).toBe(1200);
  });

  it("위로 올려 읽는 동안에는 끌어내리지 않고, 맨 아래로 돌아오거나 내가 보내면 다시 따라간다", () => {
    const { rerender } = render(<Box count={1} />);
    const el = box(2000);
    scrollTo(el, 1600);
    scrollTo(el, 900);
    follow();
    expect(el.scrollTop).toBe(900);
    pulled.mockReset();
    rerender(<Box count={2} steps={1} />);
    expect(pulled).not.toHaveBeenCalled();

    scrollTo(el, 1560);
    follow();
    expect(el.scrollTop).toBe(2000);

    scrollTo(el, 1600);
    scrollTo(el, 700);
    rerender(<Box count={3} own />);
    expect(pulled).toHaveBeenCalledTimes(1);
    follow();
    expect(el.scrollTop).toBe(2000);
  });
});
