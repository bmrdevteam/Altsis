/**
 * 맡은 자리인지: 만든 사람, 보드에서 맡은 역할. 서버(services/duty.js)와 같은 규칙이고, 판정은 서버가 다시 한다.
 * 학부모 전용 계정은 만든 사람이나 명단에 이름이 남아 있어도 담당·관리 권한을 갖지 않는다.
 * isParent는 서버가 접속할 때마다 학기 등록에 맞춰 내려 준다(관리자에게는 붙지 않는다).
 */
import { TAltBoardRole, TBoard } from "types/board";
import { schoolLevelOf, TSchoolManagerUser } from "utils/schoolManager";

export type TDutyUser = { _id?: unknown; isParent?: boolean } | null | undefined;

const idText = (value: unknown) => String(value ?? "");

export const isParentAccount = (user: TDutyUser): boolean => user?.isParent === true;

/** 이름 아래에 보일 등급. 학부모 전용 계정은 「멤버」가 아니라 「학부모」다. */
export const accountLevelOf = (user: TSchoolManagerUser & { isParent?: boolean }, schoolRef?: unknown) =>
  isParentAccount(user) ? "parent" : schoolLevelOf(user, schoolRef);

/** 만든 사람인지. makerId는 만든 사람의 user._id(보드·활동의 creator, 수업의 user) */
export const isMaker = (user: TDutyUser, makerId: unknown): boolean =>
  idText(makerId) !== "" && idText(makerId) === idText(user?._id) && !isParentAccount(user);

/** 보드에 적힌 역할로 이 사람이 실제로 맡는 역할. 학부모 전용 계정에는 관리자 자리가 없고, 작성자로 적혀 있으면 구성원이다. */
export const roleOnBoard = (user: TDutyUser, board: Pick<TBoard, "altBoardRole">): TAltBoardRole | undefined => {
  const written = board.altBoardRole?.[idText(user?._id)] as TAltBoardRole | undefined;
  if (!written || !isParentAccount(user)) return written || undefined;
  return written === "admin" ? undefined : "respondent";
};
