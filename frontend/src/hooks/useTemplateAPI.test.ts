import { renderHook } from "@testing-library/react";
import useTemplateAPI from "./useTemplateAPI";

const mockC = jest.fn();
jest.mock("hooks/useDatabase", () => ({
  __esModule: true,
  default: () => ({ C: mockC, R: jest.fn(), D: jest.fn() }),
}));

const target = {
  school: "school-oid",
  season: "s1",
  parts: ["formArchive" as const],
};
const api = () => renderHook(() => useTemplateAPI()).result.current;

beforeEach(() => {
  jest.clearAllMocks();
});

test("꾸러미 만들기는 종류를 pack으로 보낸다", async () => {
  mockC.mockResolvedValue({ template: { _id: "p1" } });
  const data = {
    title: "우리 방식",
    scope: "school" as const,
    school: "school-oid",
    formArchive: ["학적 등록"],
    formEvaluation: [],
    forms: [],
  };
  expect(await api().CPackTemplate({ data })).toEqual({
    template: { _id: "p1" },
  });
  expect(mockC).toHaveBeenCalledWith({
    location: "templates",
    data: { kind: "pack", ...data },
  });
});

test("미리 보기와 적용은 서로 다른 주소를 부른다", async () => {
  mockC
    .mockResolvedValueOnce({ plan: { items: [] } })
    .mockResolvedValueOnce({ result: { items: [], complete: true } });
  await api().CPreviewPack({ params: { _id: "p 1" }, data: target });
  expect(mockC).toHaveBeenLastCalledWith({
    location: "templates/p%201/apply/preview",
    data: target,
  });
  expect(
    await api().CApplyPack({ params: { _id: "p1" }, data: target }),
  ).toEqual({ result: { items: [], complete: true } });
  expect(mockC).toHaveBeenLastCalledWith({
    location: "templates/p1/apply",
    data: target,
  });
});

test("적용이 도중에 실패하면(500) 서버가 보낸 결과를 던지지 않고 돌려준다", async () => {
  const result = {
    complete: false,
    failed: { part: "syllabus" },
    items: [
      { part: "formArchive", name: "학적 등록", action: "add", status: "done" },
    ],
  };
  mockC.mockRejectedValue({
    response: { status: 500, data: { message: "server error", result } },
  });
  expect(
    await api().CApplyPack({ params: { _id: "p1" }, data: target }),
  ).toEqual({ result });
});

test("결과가 없는 실패(권한 없음 등)는 그대로 던진다", async () => {
  const denied = {
    response: { status: 403, data: { message: "PERMISSION_DENIED" } },
  };
  mockC.mockRejectedValue(denied);
  await expect(
    api().CApplyPack({ params: { _id: "p1" }, data: target }),
  ).rejects.toBe(denied);
});
