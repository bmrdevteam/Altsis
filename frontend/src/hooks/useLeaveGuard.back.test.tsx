/** 브라우저의 뒤로·앞으로 가기도 묻고, 남기로 하면 화면과 쓰던 것이 그대로다(#2583). 진짜 기록(jsdom)으로 확인한다. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import useLeaveGuard from "./useLeaveGuard";

let dirty = true;
const Edit = () => {
  useLeaveGuard(() => dirty);
  return (
    <>
      <input aria-label="글" defaultValue="" />
      <Link to="?panel=1">같은 화면</Link>
    </>
  );
};
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 40))));
const go = async (step: number) => {
  act(() => window.history.go(step));
  await settle();
};
const click = async (name: string) => {
  fireEvent.click(screen.getByRole("link", { name }));
  await settle();
};
let confirm: jest.SpyInstance;

beforeEach(async () => {
  dirty = true;
  confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  window.history.pushState(null, "", "/list");
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/list" element={<Link to="/edit">쓰기</Link>} />
        <Route path="/edit" element={<Edit />} />
      </Routes>
    </BrowserRouter>
  );
  await click("쓰기");
});
afterEach(() => jest.restoreAllMocks());

test("남기로 하면 몇 번을 눌러도 쓰던 것이 남고, 나가기로 하면 나간다", async () => {
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓰던 글" } });
  for (const times of [1, 2]) {
    await go(-1);
    // 묻고 나서 있던 칸으로 되돌아오는 이동이 한 번 더 있다. 바쁜 기계에서는 정한 시간 안에 끝나지 않아 끝날 때까지 기다린다.
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(times));
    await waitFor(() => expect(window.location.pathname).toBe("/edit"));
    expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
  }
  confirm.mockReturnValue(true);
  await go(-1);
  expect(await screen.findByRole("link", { name: "쓰기" })).toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(3);
});

test("고친 것이 없거나 같은 화면 안의 이동이면 묻지 않는다", async () => {
  await click("같은 화면");
  expect(window.location.search).toBe("?panel=1");
  await go(-1);
  await waitFor(() => expect(window.location.search).toBe(""));
  expect(screen.getByLabelText("글")).toBeInTheDocument();
  dirty = false;
  await go(-1);
  expect(await screen.findByRole("link", { name: "쓰기" })).toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
});
