/**
 * 계약 시험의 보드 글(계획 5묶음: 보드 글 읽기). 보드 학교(fixtureBoards.js) 위에 글을 둔다.
 * 도구와 화면이 갈릴 만한 경우를 일부러 넣는다.
 * - 읽을 사람을 고른 글(permissionRead): 고른 사람·작성자·관리자만 본다.
 * - 비공개 초안: 작성자만 본다(관리자도 못 봄).
 * - 옛 대상 지정 글(targetAudience 교사·관리자): permissionRead가 없을 때 화면은 이 값으로 거른다.
 * - 지운 글(isActive false): 어느 쪽에도 나오면 안 된다.
 * - 오래된 고정 글: 화면은 맨 앞에, 도구는 날짜순에 섞는다(목록 순서는 비교하지 않고 무엇이 보이는지만 본다).
 * - 지난 학기 보드 글: 교사 그룹으로 열었지만 이 사람들은 그 학기에 등록이 없다.
 * - 지운 보드(isActive false)에 남은 글: 화면도 도구도 누구에게나 내놓지 않는다(services/livePostBoard.js).
 * 글 제목이 비교 키라 모두 다르다. 메모리 DB에서만 쓴다(eval/mongo.js).
 */
import { Post } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { PEOPLE } from "./fixtureSchool.js";
import { BOARD_IDS, seedContractBoards } from "./fixtureBoards.js";

/** 보드마다 둔 글 제목. 지운 글은 어느 쪽에도 나오면 안 된다. */
export const POSTS = {
  lit: ["기말 범위 공지", "모둠 편성 안내", "수행평가 메모", "교사용 채점 기준", "지운 공지", "학기 시작 인사", "이교사 질문"],
  sci: ["실험 안전 수칙"],
  team: ["연수 일정", "관리자만 공지"],
  past: ["1학기 마무리"],
  gone: ["지운 보드 글"],
};
export const DELETED_POST = "지운 공지";

const post = (boardKey, title, author, at, extra = {}) => ({
  board: BOARD_IDS[boardKey],
  author: author._id,
  authorId: author.userId,
  authorName: author.userName,
  title,
  content: `${title} 본문입니다.`,
  createdAt: new Date(at),
  updatedAt: new Date(at),
  ...extra,
});

const reader = (p) => ({ user: p._id, userId: p.userId, userName: p.userName });

/** 보드 학교 + 보드 글. */
export const seedContractPosts = async () => {
  const seeded = await seedContractBoards();
  const { teacher, otherTeacher, schoolManager, student } = PEOPLE;
  await Post(EVAL_ACADEMY).create([
    post("lit", "기말 범위 공지", teacher, "2026-12-10T01:00:00.000Z"),
    post("lit", "모둠 편성 안내", teacher, "2026-12-11T01:00:00.000Z", { permissionRead: { users: [reader(student)] } }),
    post("lit", "수행평가 메모", teacher, "2026-12-12T01:00:00.000Z", { isDraft: true }),
    post("lit", "교사용 채점 기준", teacher, "2026-12-13T01:00:00.000Z", { targetAudience: { type: "teacher", users: [] } }),
    post("lit", "지운 공지", teacher, "2026-12-14T01:00:00.000Z", { isActive: false }),
    post("lit", "학기 시작 인사", teacher, "2026-09-01T01:00:00.000Z", { isPinned: true }),
    post("lit", "이교사 질문", otherTeacher, "2026-12-15T01:00:00.000Z"),
    post("sci", "실험 안전 수칙", otherTeacher, "2026-12-09T01:00:00.000Z"),
    post("team", "연수 일정", schoolManager, "2026-12-08T01:00:00.000Z"),
    post("team", "관리자만 공지", schoolManager, "2026-12-07T01:00:00.000Z", { targetAudience: { type: "manager", users: [] } }),
    post("past", "1학기 마무리", schoolManager, "2026-07-10T01:00:00.000Z"),
    post("gone", "지운 보드 글", teacher, "2026-12-16T01:00:00.000Z"),
  ]);
  return seeded;
};
