import { act, renderHook } from "@testing-library/react";
import useWayBack from "./useWayBack";

const at = (pathname: string, hash = "") => ({ pathname, search: "", hash });

it("옮겨 간 화면에서만 떠난 화면으로 돌아가는 길을 준다", () => {
  const { result, rerender } = renderHook((here) => useWayBack(here), { initialProps: at("/a/s/home", "#일정") });
  expect(result.current.back).toBeNull();
  act(() => result.current.leave("/courses/design", "캘린더"));
  expect(result.current.back).toBeNull();
  rerender(at("/a/s/courses/design"));
  expect(result.current.back).toEqual({ path: "/a/s/home#일정", name: "캘린더" });
  rerender(at("/a/s/boards"));
  expect(result.current.back).toBeNull();
});
