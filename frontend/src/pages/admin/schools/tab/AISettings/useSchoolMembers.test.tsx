/** AI 예외·한도에서 고를 사람: 지금 들어가 있는 학교가 아니라 관리하는 학교의 사람이 나온다 */
import { renderHook, waitFor } from "@testing-library/react";
import { useSchoolMembers } from "./useSchoolMembers";

const mockUsers = jest.fn();
const mockRegistrations = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ UserAPI: { RUsers: mockUsers }, RegistrationAPI: { RRegistrations: mockRegistrations } }),
}));

const user = (n: number, more = {}) => ({ _id: `u${n}`, userId: `id${n}`, userName: `이름${n}`, isActive: true, ...more });
const seasons = [
  { _id: "s1", isActivated: false },
  { _id: "s2", isActivated: true },
];

beforeEach(() => {
  mockUsers.mockReset().mockResolvedValue({
    users: [user(1), user(2), user(3), user(4, { isParent: true }), user(5, { isActive: false })],
  });
  mockRegistrations.mockReset().mockResolvedValue({
    registrations: [
      { user: "u1", userId: "id1", userName: "이름1", role: "teacher" },
      { user: "u2", userId: "id2", userName: "이름2", role: "student" },
    ],
  });
});

test("이 학교의 진행 중인 학기로 역할을 찾고, 등록되지 않은 구성원도 고를 수 있다", async () => {
  const { result } = renderHook(() => useSchoolMembers("school", seasons));
  await waitFor(() => expect(result.current.members).toHaveLength(3));
  expect(mockUsers).toHaveBeenCalledWith({ query: { sid: "school" } });
  expect(mockRegistrations.mock.calls).toEqual([[{ query: { school: "school", season: "s2" } }]]);
  expect(result.current.members.map(({ user: id, role }) => [id, role])).toEqual([
    ["u1", "teacher"],
    ["u2", "student"],
    ["u3", "member"],
  ]);
  expect(result.current.options[1].text).toContain("이름1(id1)");
});

test("진행 중인 학기가 없으면 학교 구성원만 읽는다", async () => {
  const { result } = renderHook(() => useSchoolMembers("school", [seasons[0]]));
  await waitFor(() => expect(result.current.members).toHaveLength(3));
  expect(mockRegistrations).not.toHaveBeenCalled();
});
