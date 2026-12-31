/** 활동 설정의 「AI 사용」과 학생에게 보이는 이름표 */
import { useState } from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAlterPaused, usePauseAlter } from "hooks/alterPause";
import { TAiUse } from "types/altForm";
import AiUseNote from "./AiUseTag";
import AiUseSettings from "./AiUseSettings";

const onReport = jest.fn();
let now: TAiUse | null;
const Host = () => {
  const [value, setValue] = useState<TAiUse | null>(null);
  now = value;
  return <AiUseSettings value={value} onChange={setValue} report={false} onReport={onReport} />;
};
const press = async (name: string) => userEvent.click(screen.getByRole("button", { name }));
beforeEach(() => onReport.mockReset());

test("쓰게 하면 쓴 곳을 적는 문항을 두고, 불허로 바꾸거나 풀면 뺀다", async () => {
  render(<Host />);
  expect(screen.queryByText("AI를 쓴 곳 적기")).toBeNull();
  await press("허용");
  expect(now).toEqual({ level: "free" });
  await press("일부");
  expect(onReport.mock.calls).toEqual([[true]]);
  await press("불허");
  expect(onReport.mock.calls).toEqual([[true], [false]]);
  expect(screen.queryByText("AI를 쓴 곳 적기")).toBeNull();
  await press("불허");
  expect(now).toBeNull();
  expect(onReport).toHaveBeenCalledTimes(2);
});

test("일부에서 쓸 수 있는 곳을 고르고 다시 눌러 뺀다", async () => {
  render(<Host />);
  await press("일부");
  await press("맞춤법");
  await press("자료 찾기");
  expect(now?.can).toEqual(["search", "spelling"]);
  await press("맞춤법");
  expect(now?.can).toEqual(["search"]);
});

test("학생은 이름표와 범위를 보고, 정하지 않은 활동에는 아무것도 없다", () => {
  const { container, rerender } = render(<AiUseNote />);
  expect(container).toBeEmptyDOMElement();
  rerender(<AiUseNote use={{ level: "part", can: ["ideas", "spelling"], own: "느낀 점" }} />);
  expect(screen.getByText("AI 일부")).toBeInTheDocument();
  expect(screen.getByText("써도 돼요: 생각 넓히기, 맞춤법")).toBeInTheDocument();
  expect(screen.getByText("스스로 해요: 느낀 점")).toBeInTheDocument();
  rerender(<AiUseNote use={{ level: "none" }} />);
  expect(screen.getByText("AI 불허")).toBeInTheDocument();
});

test("불허한 활동을 떠나면 Alter가 다시 열린다", () => {
  const paused = renderHook(() => useAlterPaused());
  const screenHook = renderHook(({ on }) => usePauseAlter(on), { initialProps: { on: false } });
  expect(paused.result.current).toBe(false);
  act(() => screenHook.rerender({ on: true }));
  expect(paused.result.current).toBe(true);
  act(() => screenHook.unmount());
  expect(paused.result.current).toBe(false);
});
