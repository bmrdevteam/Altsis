/**
 * 학부모에게 보이는 보드 명단.
 *
 * 보드의 멤버·작성자·읽을 사람 명단에는 다른 집 학생과 학부모가 들어 있다. 학부모 전용 계정에는
 * 교직원(그 학교의 교사·학교 관리자)과 나만 남긴다. 보드 관리의 「학부모에게 멤버 명단 보이기」(Board.parentsSeeMembers)를
 * 켠 보드는 모두 보인다. 글·댓글·채팅에 적힌 쓴 사람의 이름은 그대로다.
 * 아이디를 가리는 일은 나가는 길(services/parentWire.js)이 한다.
 */
import { listSchoolApprovers } from "./schoolApprovers.js";
import { canManageBoard } from "./boards.js";
import { isParentAccount } from "./parentAccess.js";

const idText = (value) => String(value?._id ?? value ?? "");
const plainOf = (doc) => (typeof doc?.toObject === "function" ? doc.toObject({ flattenMaps: true }) : doc);

const ACCESS_LISTS = ["members", "writers"];
const OLD_PERMISSIONS = ["permissionRead", "permissionWrite", "permissionComment"];
const CANDIDATES = ["approvalCandidates", "circulationCandidates"];

const rosterFor = (user, sees) => {
  const me = idText(user._id);
  const mine = (owner) => idText(owner) === me;
  const list = (people) => (people || []).filter((one) => mine(one?.user) || sees(idText(one?.user)));
  /** 사람 목록을 가진 칸(groups·users)에서 사람만 거른다. */
  const access = (value) => (Array.isArray(value?.users) ? { ...value, users: list(value.users) } : value);

  return {
    list,
    board: (doc) => {
      const board = { ...plainOf(doc) };
      for (const key of ACCESS_LISTS) if (board[key]) board[key] = access(board[key]);
      for (const key of OLD_PERMISSIONS) {
        if (Array.isArray(board[key]?.exceptions)) board[key] = { ...board[key], exceptions: list(board[key].exceptions) };
      }
      for (const key of CANDIDATES) if (board[key]) board[key] = list(board[key]);
      if (board.altBoardRole) {
        const roles = board.altBoardRole instanceof Map ? [...board.altBoardRole] : Object.entries(board.altBoardRole);
        board.altBoardRole = Object.fromEntries(roles.filter(([id]) => id === me || sees(id)));
      }
      return board;
    },
    /** 내가 쓴 글은 내가 고른 사람이라 모두 보인다(거르면 고쳐 저장할 때 빠진다). */
    post: (doc) => {
      if (mine(doc.author)) return doc;
      const post = { ...plainOf(doc) };
      for (const key of ["permissionRead", "targetAudience"]) if (post[key]) post[key] = access(post[key]);
      return post;
    },
    form: (doc) => {
      if (mine(doc.creator)) return doc;
      const form = { ...plainOf(doc) };
      for (const key of ACCESS_LISTS) if (form[key]) form[key] = access(form[key]);
      return form;
    },
    /** 읽음 수를 세는 데 쓰이므로 사람은 남기고 이름만 비운다. 초대로 모인 팀방은 서로 이름이 보인다. */
    room: (room) => ({
      ...room,
      participants: !room.isGeneral
        ? room.participants
        : (room.participants || []).map((one) =>
            mine(one.user) || sees(idText(one.user)) ? one : { ...one, userName: "", profile: undefined }
          ),
    }),
  };
};

const AS_IS = Object.freeze({
  list: (people) => people,
  board: (doc) => doc,
  post: (doc) => doc,
  form: (doc) => doc,
  room: (room) => room,
});

/**
 * 여러 보드를 거를 때(목록). 교직원 명단은 학교마다 한 번만 읽는다.
 * @param {string} academyId
 * @param {object} user 요청한 사람
 * @returns {(board: object) => Promise<typeof AS_IS>} 거를 것이 없는 사람이면 받은 것을 그대로 돌려주는 판
 */
export const boardRosterJudge = (academyId, user) => {
  const staffBySchool = new Map();
  return async (board) => {
    if (!isParentAccount(user) || canManageBoard(board, user)) return AS_IS;
    if (board.parentsSeeMembers === true) return AS_IS;
    const school = idText(board.school);
    if (!staffBySchool.has(school)) {
      staffBySchool.set(
        school,
        listSchoolApprovers(academyId, board).then((people) => new Set(people.map((one) => idText(one.user))))
      );
    }
    const staff = await staffBySchool.get(school);
    return rosterFor(user, (id) => staff.has(id));
  };
};

/** 보드 하나의 명단을 거르는 판. */
export const boardRoster = (academyId, board, user) => boardRosterJudge(academyId, user)(board);
