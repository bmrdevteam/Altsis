/** 보드 표의 「멤버」「작성 권한」 칸: 열어 둔 역할과 따로 넣은 사람 수를 함께 적는다. 예: 「교사, 학생, 2명」 */
import i18n from "i18n";
import { resolveBoardMembers, resolveBoardWriters } from "pages/boards/altBoard/formAccess";
import { TBoard, TBoardMembers } from "types/board";

const roleNames = ({ manager, teacher, student, parent }: TBoardMembers["groups"]): string[] => [
  ...(manager ? [i18n.t("admin:c.admin")] : []),
  ...(teacher ? [i18n.t("admin:bm.byTeacher")] : []),
  ...(student ? [i18n.t("admin:bm.byStudent")] : []),
  ...(parent ? [i18n.t("admin:c.parent")] : []),
];

const peopleText = (groups: TBoardMembers["groups"], count: number): string =>
  [...roleNames(groups), ...(count ? [i18n.t("admin:c.people", { n: count })] : [])].join(", ") || "-";

/** 멤버로 넣은 사람과 보드 안 역할을 받은 사람은 같은 사람일 수 있다 */
export const boardMembersText = (board: TBoard): string => {
  if (board.isDefault) return i18n.t("admin:bm.all");
  const { groups, users = [] } = resolveBoardMembers(board);
  const ids = new Set([...users.map(({ user }) => String(user)), ...Object.keys(board.altBoardRole ?? {})]);
  return peopleText(groups, ids.size);
};

export const boardWritersText = (board: TBoard): string => {
  const { groups, users = [] } = resolveBoardWriters(board);
  return peopleText(groups, users.length);
};
