export const SETTINGS_TABS = [
  "user",
  "notification",
  "routine",
  "memory",
  "skills",
  "mcp",
  "connections",
  "theme",
  "app",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

const TAB_SET = new Set<string>(SETTINGS_TABS);

/**
 * 예전에 따로 있던 칸은 「사용자 정보」 안의 묶음이 되었다.
 * 북마크와 이미 나간 링크(?tab=security 등)는 사용자 정보의 그 묶음으로 연다.
 */
const ACCOUNT_SECTION_BY_OLD_TAB = {
  social: "login",
  security: "login",
  school: "school",
  language: "language",
} as const;

export type AccountSection =
  (typeof ACCOUNT_SECTION_BY_OLD_TAB)[keyof typeof ACCOUNT_SECTION_BY_OLD_TAB];

/** 주소가 가리키는 사용자 정보 안의 묶음. 없으면 null(맨 위). */
export function accountSectionOf(raw: string | null | undefined): AccountSection | null {
  if (!raw || !Object.prototype.hasOwnProperty.call(ACCOUNT_SECTION_BY_OLD_TAB, raw)) return null;
  return ACCOUNT_SECTION_BY_OLD_TAB[raw as keyof typeof ACCOUNT_SECTION_BY_OLD_TAB];
}

export function parseSettingsTab(raw: string | null | undefined): SettingsTab {
  if (raw && TAB_SET.has(raw)) {
    return raw as SettingsTab;
  }
  return "user";
}

/** 학생으로만 쓰는 계정인가. 학교 관리자는 학생 등록이 있어도 관리자다. */
export function isStudentOnly(auth: string | null | undefined, role: string | null | undefined): boolean {
  return role === "student" && !["owner", "admin", "manager"].includes(String(auth || ""));
}

type OpenMenus = { isParent?: boolean; isStudent?: boolean };

/** 지금 열 칸. 볼 수 없는 칸은 주소로 직접 열어도 첫 칸으로 간다. */
export function resolveSettingsTab(
  raw: string | null | undefined,
  open: OpenMenus
): SettingsTab {
  const tab = parseSettingsTab(raw);
  return isSettingsMenuVisible(isAlterTab(tab) ? "alter" : tab, open) ? tab : "user";
}

/** 메뉴에 보일 칸인가. */
export function isSettingsMenuVisible(key: string, { isParent, isStudent }: OpenMenus): boolean {
  // 학부모 화면에는 Alter가 없다. 열면 권한 오류만 보였다(#2379). 학생은 칸마다 쓸 수 없다는 글만 보였다.
  return key !== "alter" || !(isParent || isStudent);
}

/**
 * Alter(AI) 설정은 왼쪽 메뉴에서 「Alter」 하나로 묶고, 안에서 이 순서로 나눈다.
 * 주소(?tab=memory 등)는 예전 그대로 둬서 구글 연결에서 돌아오는 주소와 북마크가 깨지지 않게 한다.
 */
export const ALTER_TABS = [
  "memory",
  "skills",
  "routine",
  "connections",
  "mcp",
] as const;

export type AlterTab = (typeof ALTER_TABS)[number];

const ALTER_TAB_SET = new Set<string>(ALTER_TABS);

export function isAlterTab(tab: string | null | undefined): tab is AlterTab {
  return !!tab && ALTER_TAB_SET.has(tab);
}

/** 메뉴에서 「Alter」를 눌렀을 때 처음 여는 칸 */
export const DEFAULT_ALTER_TAB: AlterTab = "memory";

export type SettingsMenuKey = Exclude<SettingsTab, AlterTab> | "alter";

/**
 * 설정의 왼쪽 메뉴. 「alter」는 Alter 칸 묶음이다. 상단 검색도 이 목록으로 찾는다. 이름은 사전(settings:section.<key>)에서 찾는다.
 * 계정 → Alter → 화면·기기 순으로 둔다. 계정에 딸린 것(로그인·등록된 학교·언어)은 모두 「사용자 정보」 안에 있다.
 */
export const SETTINGS_MENU: { key: SettingsMenuKey; icon: string }[] = [
  { key: "user", icon: "profile" },
  { key: "notification", icon: "notification" },
  { key: "alter", icon: "sparkle" },
  { key: "theme", icon: "grid" },
  { key: "app", icon: "addToHome" },
];

/** 그 메뉴를 바로 여는 주소 */
export function settingsMenuPath(key: SettingsMenuKey): string {
  if (key === "user") return "/settings";
  return `/settings?tab=${key === "alter" ? DEFAULT_ALTER_TAB : key}`;
}
