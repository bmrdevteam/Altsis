import { useRef } from "react";
import { render, screen } from "@testing-library/react";
import { useKeepInView } from "./useKeepInView";

const box = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => "" });

const Popup = ({ position }: { position: "fixed" | "absolute" }) => {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInView(ref);
  return (
    <span data-testid="anchor">
      <div ref={ref} data-testid="popup" style={{ position }} />
    </span>
  );
};

describe("useKeepInView의 자리", () => {
  /** 단추는 anchor, 창은 popup에서 시작한다 */
  const place = (position: "fixed" | "absolute", anchor: number, popup: number, screenWidth: number) => {
    jest.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(screenWidth);
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.dataset.testid === "popup" ? box(popup, 120) : box(anchor, 30);
    });
    render(<Popup position={position} />);
    return popup + parseFloat(screen.getByTestId("popup").style.marginLeft);
  };
  afterEach(() => jest.restoreAllMocks());

  test("옆으로 민 도구 줄에서도 화면에 붙인 창이 단추 아래에 온다", () => {
    expect(place("fixed", 600, 842, 820)).toBe(600);
  });

  test("단추가 화면 오른쪽 끝이면 창이 화면 안에서 끝난다", () => {
    expect(place("fixed", 760, 1002, 820)).toBe(692);
  });

  test("넓은 화면의 창은 제자리를 지킨다", () => {
    expect(place("absolute", 600, 590, 1200)).toBe(590);
  });
});
