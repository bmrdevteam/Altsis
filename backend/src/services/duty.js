/**
 * 맡은 자리인지: 만든 사람, 수업의 담당 교사, 보드에서 맡은 역할. 이 자리로 권한을 주는 판정은 모두 여기서 묻는다.
 *
 * 명단과 만든 사람은 그때 적힌 기록이라, 그 뒤 학기 등록이 모두 학부모로 바뀐 계정도 그대로 남는다.
 * 학부모 전용 계정은 학교 구성원이 아니므로 담당·관리 권한을 갖지 않는다: 만든 사람도 담당도 아니고, 보드에서는 읽고 내는 사람이다.
 * 자기가 쓴 글·댓글·응답은 맡은 자리가 아니라 자기 것이라 여기서 보지 않는다.
 *
 * user는 접속할 때 등록에 맞춘 문서(services/accountAccess.js)다. DB에서 바로 읽은 문서를 넘길 때는 isParent·auth·schools를 함께 읽는다.
 * 이 파일은 DB를 부르지 않는다.
 */
import { isParentAccount } from "./parentAccess.js";

const idText = (value) => String(value?._id ?? value ?? "");

const isMe = (user, id) => idText(user) !== "" && idText(id) === idText(user);

/** 만든 사람인지. makerId는 만든 사람의 user._id(보드·활동의 creator, 수업의 user, 글의 author). */
export const isMaker = (user, makerId) => isMe(user, makerId) && !isParentAccount(user);

/** 수업의 담당 교사인지. course는 teachers가 있는 수업이나 수강 문서. */
export const isCourseTeacher = (user, course) =>
  (course?.teachers || []).some((teacher) => teacher?._id != null && isMe(user, teacher._id)) && !isParentAccount(user);

/**
 * 보드에 적힌 역할(altBoardRole)로 이 사람이 실제로 맡는 역할.
 * 학부모 전용 계정에는 관리자 자리가 없고, 작성자로 적혀 있으면 구성원(respondent)이다.
 * @param {"admin"|"writer"|"respondent"|undefined} written
 * @returns {"admin"|"writer"|"respondent"|undefined}
 */
export const boardRoleFor = (user, written) => {
  if (!written || !isParentAccount(user)) return written;
  return written === "admin" ? undefined : "respondent";
};
