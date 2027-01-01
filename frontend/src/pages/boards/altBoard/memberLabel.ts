import i18n from "i18n";
import { nameWithLoginId } from "utils/personId";
export type TMemberIdentity = {
  user?: string;
  userName: string;
  userId: string;
  role?: string;
  grade?: string;
  group?: string;
};

/** 역할 이름(교사·학생). 화면 언어를 따른다. 검색도 이 글자로 맞춘다. */
const roleLabel = (role?: string): string =>
  role === "teacher" || role === "student" ? i18n.t(`forms:builder.role.${role}`) : "";

/** `이름(아이디)[역할/학년/그룹]`. 빈 칸은 슬래시 없이 생략 */
export const formatMemberIdentity = (m: TMemberIdentity): string => {
  const role = roleLabel(m.role);
  const grade = String(m.grade || "").trim();
  const group = String(m.group || "").trim();
  const bracket = [role, grade, group].filter(Boolean).join("/");
  const name = nameWithLoginId(m);
  return bracket ? `${name}[${bracket}]` : name;
};

export const memberMatchesQuery = (
  m: TMemberIdentity,
  query: string
): boolean => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return formatMemberIdentity(m).toLowerCase().includes(q);
};
