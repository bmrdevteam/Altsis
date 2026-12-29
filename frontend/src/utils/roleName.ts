import i18n from "i18n";

const ROLES = ["student", "teacher", "parent", "admin"] as const;
type TNamedRole = (typeof ROLES)[number];

/** 역할 이름(「학생」 등). 화면 언어를 따른다. 모르는 역할은 적힌 그대로 보인다. */
export const roleName = (role: string): string =>
  ROLES.includes(role as TNamedRole) ? i18n.t(`common:ui.role.${role as TNamedRole}`) : role;
