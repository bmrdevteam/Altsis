import { act, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import useFormResponseGuard from "./useFormResponseGuard";

type Guard = ReturnType<typeof useFormResponseGuard>;
let guard: Guard;
let go: (to: string) => void = () => {};

const fields = [
  { _id: "text", type: "text" },
  { _id: "doc", type: "docResponse" },
];

const Page = ({ editing = true, resetKey = "a" }) => {
  const navigate = useNavigate();
  go = navigate;
  guard = useFormResponseGuard({ isLoading: false, editing, fields, resetKey });
  return <div>응답 화면</div>;
};

const renderPage = (props?: { editing?: boolean; resetKey?: string }) =>
  render(
    <MemoryRouter initialEntries={["/form"]}>
      <Routes>
        <Route path="/form" element={<Page {...props} />} />
        <Route path="/list" element={<div>목록</div>} />
      </Routes>
    </MemoryRouter>
  );

const conflictError = (updatedAt: string) => ({
  response: { status: 409, data: { message: "ROW_CONFLICT", updatedAt } },
});

const row = (id: string, updatedAt: string) =>
  ({ _id: id, _updatedAt: updatedAt }) as any;

describe("useFormResponseGuard 나가기 경고", () => {
  afterEach(() => jest.restoreAllMocks());

  test("응답 문서 칸의 값 변화만으로는 묻지 않는다", () => {
    const confirm = jest.spyOn(window, "confirm");
    const { queryByText } = renderPage();
    act(() => guard.noteChange("doc"));
    act(() => go("/list"));
    expect(confirm).not.toHaveBeenCalled();
    expect(queryByText("목록")).not.toBeNull();
  });

  test("응답 문서를 직접 고치면 묻고, 취소하면 남는다", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    const { queryByText } = renderPage();
    act(() => guard.noteUserEdit());
    act(() => go("/list"));
    expect(confirm).toHaveBeenCalled();
    expect(queryByText("응답 화면")).not.toBeNull();
  });

  test("다른 칸을 고쳐도 묻는다", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    act(() => guard.noteChange("text"));
    act(() => go("/list"));
    expect(confirm).toHaveBeenCalled();
  });

  test("작성 중이 아니면 묻지 않는다", () => {
    const confirm = jest.spyOn(window, "confirm");
    renderPage({ editing: false });
    act(() => guard.noteUserEdit());
    act(() => go("/list"));
    expect(confirm).not.toHaveBeenCalled();
  });

  test("저장하고 나면 묻지 않는다", async () => {
    const confirm = jest.spyOn(window, "confirm");
    renderPage();
    act(() => guard.noteUserEdit());
    await act(async () => {
      await guard.save(null, async () => ({ row: row("r1", "2026-01-01") }));
    });
    act(() => go("/list"));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("useFormResponseGuard 저장", () => {
  afterEach(() => jest.restoreAllMocks());

  test("새 응답은 기준 시각을 보내지 않는다", async () => {
    renderPage();
    const call = jest.fn(async () => ({ row: row("r1", "t1") }));
    await act(async () => {
      await guard.save(null, call);
    });
    expect(call).toHaveBeenCalledWith({});
  });

  test("기존 행은 불러온 시각을 보내고, 자기 저장 뒤에는 새 시각을 보낸다", async () => {
    renderPage();
    const call = jest
      .fn()
      .mockResolvedValueOnce({ row: row("r1", "2026-01-02T00:00:00Z") })
      .mockResolvedValueOnce({ row: row("r1", "2026-01-03T00:00:00Z") });
    const stale = row("r1", "2026-01-01T00:00:00Z");
    await act(async () => {
      await guard.save(stale, call);
      await guard.save(stale, call);
    });
    expect(call.mock.calls[0][0]).toEqual({
      baseUpdatedAt: "2026-01-01T00:00:00Z",
    });
    expect(call.mock.calls[1][0]).toEqual({
      baseUpdatedAt: "2026-01-02T00:00:00Z",
    });
  });

  test("충돌이 나면 묻고, 확인하면 덮어쓴다", async () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    const call = jest
      .fn()
      .mockRejectedValueOnce(conflictError("2026-01-05T00:00:00Z"))
      .mockResolvedValueOnce({ row: row("r1", "2026-01-06T00:00:00Z") });
    let result: any;
    await act(async () => {
      result = await guard.save(row("r1", "2026-01-01T00:00:00Z"), call);
    });
    expect(confirm).toHaveBeenCalled();
    expect(call.mock.calls[1][0]).toEqual({
      baseUpdatedAt: "2026-01-01T00:00:00Z",
      force: true,
    });
    expect(result.row._id).toBe("r1");
  });

  test("충돌에서 취소하면 저장하지 않고 null을 돌려준다", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    const call = jest
      .fn()
      .mockRejectedValueOnce(conflictError("2026-01-05T00:00:00Z"));
    let result: any = "unset";
    await act(async () => {
      result = await guard.save(row("r1", "2026-01-01T00:00:00Z"), call);
    });
    expect(result).toBeNull();
    expect(call).toHaveBeenCalledTimes(1);
  });

  test("충돌이 아닌 오류는 그대로 던진다", async () => {
    renderPage();
    const call = jest.fn().mockRejectedValueOnce(new Error("boom"));
    await expect(
      guard.save(row("r1", "2026-01-01T00:00:00Z"), call)
    ).rejects.toThrow("boom");
  });
});
