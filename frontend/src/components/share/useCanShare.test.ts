/** 외부 공유가 보이는 사람: 켠 학교의 교사, 그리고 꺼져 있어도 켤 수 있는 관리자 */
import { renderHook } from "@testing-library/react";
import useCanShare from "./useCanShare";

let mockAuth: object | null = null;
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => mockAuth }));

const seen = (role: string, shareEnabled: boolean | undefined, schoolAuth = "member") => {
  mockAuth = { currentSchool: { _id: "s1", shareEnabled }, currentRegistration: { role }, currentUser: { auth: "member", schools: [{ school: "s1", schoolAuth }] } };
  return renderHook(() => useCanShare()).result.current;
};

test("교사는 켠 학교에서만, 관리자는 늘, 학생에게는 보이지 않는다", () => {
  expect([seen("teacher", true), seen("teacher", false), seen("teacher", undefined)]).toEqual([true, false, false]);
  expect([seen("teacher", false, "manager"), seen("student", undefined, "manager")]).toEqual([true, true]);
  expect([seen("student", true), seen("student", false)]).toEqual([false, false]);
});
