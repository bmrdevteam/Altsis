/** 양식·기록을 고치다 활동 목록으로 나가면 묻고, 두 번 묻지 않는다(#2583). 진짜 기록(jsdom)으로 확인한다. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, useLocation, useNavigate } from "react-router-dom";
import useActivityLeave, { leavesActivity } from "./useActivityLeave";

const Detail = ({ back }: { back: () => void }) => {
  const { leave, exit } = useActivityLeave(() => true, back);
  return (
    <>
      <input aria-label="글" defaultValue="" />
      <button onClick={leave}>목록으로</button>
      <button onClick={exit}>지우고 나가기</button>
    </>
  );
};
const Board = () => {
  const navigate = useNavigate();
  const open = new URLSearchParams(useLocation().search).has("form");
  if (open) return <Detail back={() => navigate(-1)} />;
  return <button onClick={() => navigate("/boards/b1?form=f1&mode=edit#activities")}>수정</button>;
};
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 40))));
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
let confirm: jest.SpyInstance;

beforeEach(async () => {
  confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  window.history.pushState(null, "", "/boards/b1#activities");
  render(<BrowserRouter><Board /></BrowserRouter>);
  await press("수정");
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓰던 글" } });
});
afterEach(() => jest.restoreAllMocks());

test("브라우저 뒤로 가기: 남기로 하면 쓰던 글이 남고, 나가기로 하면 목록이다", async () => {
  act(() => window.history.back());
  await settle();
  await waitFor(() => expect(window.location.search).toBe("?form=f1&mode=edit"));
  expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
  expect(confirm).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true);
  act(() => window.history.back());
  expect(await screen.findByRole("button", { name: "수정" })).toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(2);
});

test("화면의 단추는 한 번만 묻고, 지운 뒤에는 묻지 않는다", async () => {
  await press("목록으로");
  expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
  confirm.mockReturnValue(true);
  await press("목록으로");
  expect(await screen.findByRole("button", { name: "수정" })).toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(2);
  await press("수정");
  await press("지우고 나가기");
  expect(await screen.findByRole("button", { name: "수정" })).toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(2);
});

test("첫 저장으로 주소가 바뀌거나 다른 탭에서 남은 파라미터를 치우는 것은 떠나는 것이 아니다", () => {
  const at = (search: string, hash = "#activities") => ({ pathname: "/boards/b1", search, hash });
  expect(leavesActivity(at("?form=f1&mode=edit"), at("?form=new&mode=edit"))).toBe(false);
  expect(leavesActivity(at("", "#docs"), at("?form=f1", "#docs"))).toBe(false);
  expect(leavesActivity("/boards/b1#activities", at("?sheet=f1"))).toBe(true);
  expect(leavesActivity("/boards/b1#docs", at("?form=f1"))).toBe(true);
});
