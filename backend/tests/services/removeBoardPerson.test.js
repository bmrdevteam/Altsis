/** 보드에서 나가면 구성원으로 볼 자취(멤버·작성자·보드 역할)가 모두 사라진다. */
import { isBoardMemberAsUser, removeBoardPerson } from "../../src/services/boards.js";

const entry = (id) => ({ user: `oid-${id}`, userId: id, userName: id });
const person = (id) => ({ _id: `oid-${id}`, userId: id, auth: "member", schools: [] });

const makeBoard = () => {
  const marked = [];
  return {
    schoolId: "school1",
    scope: "school",
    members: { groups: {}, users: [entry("kim"), entry("lee")] },
    writers: { groups: {}, users: [entry("kim")] },
    altBoardRole: new Map([
      ["oid-kim", "writer"],
      ["oid-lee", "respondent"],
    ]),
    markModified: (path) => marked.push(path),
    marked,
  };
};

test("나간 사람은 더는 구성원이 아니고, 남은 사람은 그대로다", () => {
  const board = makeBoard();
  expect(isBoardMemberAsUser(board, person("lee"), null)).toBe(true);
  removeBoardPerson(board, { user: "oid-lee", userId: "lee" });
  expect(isBoardMemberAsUser(board, person("lee"), null)).toBe(false);
  expect(isBoardMemberAsUser(board, person("kim"), null)).toBe(true);
  expect(board.marked).toEqual(["members", "writers", "altBoardRole"]);
});

test("아이디만 알아도 보드 역할까지 지운다", () => {
  const board = makeBoard();
  removeBoardPerson(board, { userId: "kim" });
  expect(board.writers.users).toEqual([]);
  expect([...board.altBoardRole.keys()]).toEqual(["oid-lee"]);
});
