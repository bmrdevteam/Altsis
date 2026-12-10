export const SETTINGS_TABS = [
  "user",
  "social",
  "security",
  "notification",
  "routine",
  "memory",
  "skills",
  "mcp",
  "connections",
  "school",
  "theme",
  "app",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

const TAB_SET = new Set<string>(SETTINGS_TABS);

export function parseSettingsTab(raw: string | null | undefined): SettingsTab {
  if (raw && TAB_SET.has(raw)) {
    return raw as SettingsTab;
  }
  return "user";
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
