import { act, renderHook } from "@testing-library/react";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TDriveItem } from "types/drive";
import type { TFileHandle } from "./FileEditor";
import useFileSave from "./useFileSave";

jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { UContent: jest.fn() } }));
jest.mock("./drafts", () => ({ dropDraft: jest.fn(async () => undefined), storeDraft: jest.fn() }));
jest.mock("./fileContent", () => ({ fileOfContent: async (_mode: string, content: string) => new File([content], "a.md") }));
jest.mock("./thumbs", () => ({ sendContentThumb: async () => undefined }));

const item = { id: "i1", name: "a.md" } as TDriveItem;
const upload = DriveAPI.UContent as jest.Mock;

const open = (read: () => Promise<string>) => {
  const editor = { current: { read } as unknown as TFileHandle };
  const start = { base: "v1", lost: [], dirty: false } as never;
  return renderHook(() => useFileSave({ item, mode: "document", userId: "u1", start, editor, onSaved: jest.fn(), onThumb: jest.fn() }));
};

beforeEach(() => upload.mockReset().mockResolvedValue({ version: "v2", modifiedAt: "2026-12-29T00:00:00Z" }));

test("저장하며 치던 글을 마친 것까지 저장한 것으로 친다", async () => {
  // 발표 편집기는 읽을 때 치던 칸을 마치고, 그것도 고친 것으로 알린다
  const { result } = open(async () => {
    result.current.markEdited();
    return "치던 글";
  });
  act(() => result.current.markEdited());
  await act(async () => void (await result.current.save()));
  expect(result.current.state).toBe("clean");
  expect(result.current.isDirty()).toBe(false);
});

test("올리는 사이에 더 고친 것은 저장한 것으로 치지 않는다", async () => {
  const { result } = open(async () => "글");
  upload.mockImplementation(async () => {
    result.current.markEdited();
    return { version: "v2", modifiedAt: "2026-12-29T00:00:00Z" };
  });
  act(() => result.current.markEdited());
  await act(async () => void (await result.current.save()));
  expect(result.current.state).toBe("dirty");
});

test("치다 버린 글만 있으면 고친 것이 없고, 그 전에 고친 것은 남는다", async () => {
  const { result } = open(async () => "글");
  act(() => {
    result.current.markEdited();
    result.current.markEdited();
  });
  expect(result.current.state).toBe("dirty");
  act(() => result.current.takeBack(2));
  expect(result.current.state).toBe("clean");
  expect(result.current.isDirty()).toBe(false);

  act(() => {
    result.current.markEdited();
    result.current.markEdited();
  });
  act(() => result.current.takeBack(1));
  expect(result.current.isDirty()).toBe(true);

  // 저장한 뒤로도 같다
  await act(async () => void (await result.current.save()));
  act(() => result.current.markEdited());
  act(() => result.current.takeBack(1));
  expect(result.current.state).toBe("clean");
});
