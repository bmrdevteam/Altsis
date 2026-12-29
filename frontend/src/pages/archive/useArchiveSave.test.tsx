import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import useArchiveSave from "./useArchiveSave";

const mockUpdate = jest.fn();
const mockAlert = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ ArchiveAPI: { UArchiveByRegistration: (...args: any[]) => mockUpdate(...args) } }),
  ALERT_ERROR: (err: any) => mockAlert(err),
}));

let save: ReturnType<typeof useArchiveSave>;
const Page = () => {
  save = useArchiveSave("종합의견");
  return <div>{save.popup}</div>;
};

const target = (name: string) => ({
  archiveId: `archive-${name}`,
  registration: `reg-${name}`,
  name,
  changes: { edited: [{ base: { "1학기": "처음" }, values: { "1학기": "내 글" } }], added: [], removed: [] },
});
const refused = (data: object) => ({ response: { status: 409, data } });
const conflict = refused({
  message: "ARCHIVE_CONFLICT",
  conflicts: [{ kind: "cell", field: "1학기", mine: "내 글", theirs: "먼저 저장된 글" }],
});
const accepted = (text: string) => ({ archive: { data: { 종합의견: { "1학기": text } } } });

beforeEach(() => {
  mockUpdate.mockReset();
  mockAlert.mockReset();
  render(<Page />);
});

const start = (names: string[]) => {
  let done: any;
  act(() => {
    done = save.saveAll(names.map(target), () => {});
  });
  return done as ReturnType<typeof save.saveAll>;
};

test("겹치지 않으면 묻지 않고, 바뀐 것만 보낸다", async () => {
  mockUpdate.mockResolvedValue(accepted("내 글"));
  let result: any;
  await act(async () => {
    result = await save.saveAll([target("가")], () => {});
  });
  expect(mockUpdate).toHaveBeenCalledWith({
    params: { _id: "archive-가" },
    data: { label: "종합의견", changes: target("가").changes, registration: "reg-가" },
  });
  expect(result.saved.get("archive-가")).toEqual({ "1학기": "내 글" });
  expect(screen.queryByText("먼저 저장된 글")).toBeNull();
});

test("같은 칸이 겹치면 두 글을 보여 주고, 고른 뒤에만 저장된다", async () => {
  mockUpdate.mockRejectedValueOnce(conflict).mockResolvedValueOnce(accepted("내 글"));
  const done = start(["가"]);
  await screen.findAllByText("먼저 저장된 글");
  expect(screen.getByRole("radio", { name: /내 글/ })).toHaveAttribute("aria-checked", "false");
  fireEvent.click(screen.getByText("저장"));
  expect(mockUpdate).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("radio", { name: /내 글/ }));
  await act(async () => {
    fireEvent.click(screen.getByText("저장"));
    await done;
  });
  expect(mockUpdate.mock.calls[1][0].data.changes.edited).toEqual([
    { base: { "1학기": "먼저 저장된 글" }, values: { "1학기": "내 글" } },
  ]);
  expect((await done).failed).toEqual([]);
  await waitFor(() => expect(screen.queryByRole("radio")).toBeNull());
});

test("고르지 않고 취소하면 그 학생만 저장하지 않은 채로 남는다", async () => {
  mockUpdate.mockRejectedValueOnce(conflict).mockResolvedValueOnce(accepted("내 글"));
  const done = start(["가", "나"]);
  await screen.findAllByText("먼저 저장된 글");
  await act(async () => {
    fireEvent.click(screen.getByText("취소"));
    await done;
  });
  const { saved, failed } = await done;
  expect(failed).toEqual(["가"]);
  expect(Array.from(saved.keys())).toEqual(["archive-나"]);
});

test("다른 사람이 일괄 등록 중이면 알리고 나머지 학생도 저장하지 않은 것으로 남긴다", async () => {
  mockUpdate.mockRejectedValue(refused({ message: "ARCHIVE_BULK_LOCK_HELD" }));
  let result: any;
  await act(async () => {
    result = await save.saveAll([target("가"), target("나")], () => {});
  });
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockAlert).toHaveBeenCalledTimes(1);
  expect(result.failed).toEqual(["가", "나"]);
});

test("앞선 저장이 끝난 뒤에 다음 저장이 바뀐 것을 견준다. 앞이 실패해도 멈추지 않는다", async () => {
  const order: string[] = [];
  let release: any;
  const first = save.inOrder(async () => {
    order.push("앞 시작");
    await new Promise((resolve) => (release = resolve));
    order.push("앞 끝");
    throw new Error("실패");
  });
  const second = save.inOrder(async () => { order.push("뒤 시작"); });
  await waitFor(() => expect(order).toEqual(["앞 시작"]));
  release();
  await expect(first).rejects.toThrow("실패");
  await second;
  expect(order).toEqual(["앞 시작", "앞 끝", "뒤 시작"]);
});
