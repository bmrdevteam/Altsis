/** 보드에서 사람을 찾는 칸: 학부모는 그 보드의 멤버에서, 그 밖에는 학교 명단에서 찾는다. */
import { renderHook } from "@testing-library/react";
import useBoardPeople from "./useBoardPeople";

const mockUser: { _id: string; isParent?: boolean } = { _id: "me" };
const mockMembers = jest.fn();
const mockUsers = jest.fn();
const mockSearch = jest.fn();
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: mockUser, currentSchool: { school: "s1" }, currentSeason: { _id: "t1" } }),
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    BoardAPI: { RBoardMemberList: (props: unknown) => mockMembers(props) },
    UserAPI: { RUsers: (props: unknown) => mockUsers(props) },
    ChatAPI: { RChatUsers: (props: unknown) => mockSearch(props) },
  }),
}));

const board = { _id: "b1" };
const people = () => renderHook(() => useBoardPeople()).result.current;

beforeEach(() => {
  mockMembers.mockResolvedValue({
    users: [
      { user: "me", userId: "kim0", userName: "김하나" },
      { user: "u1", userId: "kim1", userName: "김두리" },
      { user: "u2", userId: "lee1", userName: "이세나" },
    ],
  });
  mockUsers.mockResolvedValue({ users: [{ _id: "u9", userId: "all", userName: "학교" }] });
  mockSearch.mockResolvedValue({ users: [{ _id: "u9", userId: "all", userName: "학교" }] });
});

test("학부모는 그 보드의 멤버에서 찾고 나는 뺀다", async () => {
  mockUser.isParent = true;
  const { listPeople, searchPeople } = people();
  expect((await searchPeople(board, " KIM ")).map((one) => one._id)).toEqual(["u1"]);
  expect((await listPeople(board)).map((one) => one._id)).toEqual(["me", "u1", "u2"]);
  expect(mockMembers).toHaveBeenCalledTimes(1);
  expect(mockUsers).not.toHaveBeenCalled();
  expect(mockSearch).not.toHaveBeenCalled();
});

test("학부모에게 기본 보드의 명단은 비어 있다", async () => {
  mockUser.isParent = true;
  expect(await people().listPeople({ ...board, isDefault: true })).toEqual([]);
  expect(mockMembers).not.toHaveBeenCalled();
});

test("학교 구성원은 학교 명단에서 찾는다", async () => {
  mockUser.isParent = false;
  const { listPeople, searchPeople } = people();
  expect((await listPeople(board)).map((one) => one._id)).toEqual(["u9"]);
  await searchPeople(board, "학");
  expect(mockSearch).toHaveBeenCalledWith({ query: { q: "학", sid: "s1" } });
});
