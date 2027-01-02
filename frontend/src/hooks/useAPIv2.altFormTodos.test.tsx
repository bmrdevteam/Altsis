/** 활동을 공개·비공개·삭제하면 사이드바의 할 일 수를 다시 읽는다. 지운 활동의 수가 새로고침 전까지 남았다. */
import { renderHook } from "@testing-library/react";
import useAPIv2 from "./useAPIv2";

const mockWrite = jest.fn();
jest.mock("hooks/useDatabase", () => ({
  __esModule: true,
  default: () => ({ C: mockWrite, R: mockWrite, U: mockWrite, D: mockWrite }),
}));

test("활동을 고치거나 지우면 할 일 신호를 보내고, 실패하면 보내지 않는다", async () => {
  const heard = jest.fn();
  window.addEventListener("altsis:todos-changed", heard);
  const { AltFormAPI } = renderHook(() => useAPIv2()).result.current;
  mockWrite.mockResolvedValue({ form: {} });
  await AltFormAPI.UAltForm({ params: { _id: "f" }, data: { isDraft: true } });
  expect(heard).toHaveBeenCalledTimes(1);
  await AltFormAPI.DAltForm({ params: { _id: "f" } });
  expect(heard).toHaveBeenCalledTimes(2);
  mockWrite.mockRejectedValue(new Error("x"));
  await expect(AltFormAPI.DAltForm({ params: { _id: "f" } })).rejects.toThrow(
    "x",
  );
  expect(heard).toHaveBeenCalledTimes(2);
  window.removeEventListener("altsis:todos-changed", heard);
});
