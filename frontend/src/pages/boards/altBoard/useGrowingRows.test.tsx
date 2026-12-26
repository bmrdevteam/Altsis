import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { ROW_STEP, useGrowingRows } from "./useGrowingRows";

let reach: () => void = () => {};
class FakeObserver {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    reach = () => callback([{ isIntersecting: true }]);
  }
  observe() {}
  disconnect() {}
}

const Table = ({ total, sort = "a", all = false }: { total: number; sort?: string; all?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const { shown, endRef } = useGrowingRows(total, sort, box, all);
  return (
    <div ref={box}>
      <output>{shown}</output>
      <table>
        <tbody>{shown < total && <tr ref={endRef} />}</tbody>
      </table>
    </div>
  );
};
const shown = () => Number(screen.getByRole("status").textContent);

describe("useGrowingRows", () => {
  beforeEach(() => {
    (window as { IntersectionObserver?: unknown }).IntersectionObserver = FakeObserver;
  });
  afterEach(() => {
    delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
  });

  test("끝이 가까워질 때마다 더 그리고, 모든 행에서 멈춘다", () => {
    render(<Table total={ROW_STEP * 2 + 5} />);
    expect(shown()).toBe(ROW_STEP);
    act(() => reach());
    expect(shown()).toBe(ROW_STEP * 2);
    act(() => reach());
    expect(shown()).toBe(ROW_STEP * 2 + 5);
  });

  test("정렬·검색이 바뀌면 처음부터 다시 나눠 그린다", () => {
    const { rerender } = render(<Table total={1000} />);
    act(() => reach());
    rerender(<Table total={1000} sort="b" />);
    expect(shown()).toBe(ROW_STEP);
    act(() => reach());
    expect(shown()).toBe(ROW_STEP * 2);
  });

  test("인쇄할 때는 모두 그린다", () => {
    render(<Table total={1000} all />);
    expect(shown()).toBe(1000);
  });

  test("지켜볼 수 없는 브라우저에서는 모두 그린다", () => {
    delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
    render(<Table total={1000} />);
    expect(shown()).toBe(1000);
  });
});
