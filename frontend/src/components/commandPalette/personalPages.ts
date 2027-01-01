/** 옆 메뉴 목록에 없는 내 화면(내 정보·목표·설정). 상단 검색에서 이름으로 찾는다. */
import i18n from "i18n";
import {
  isSettingsMenuVisible,
  SETTINGS_MENU,
  settingsMenuPath,
} from "pages/settings/settingsTab";

export type PersonalPage = {
  key: string;
  label: string;
  path: string;
  /** 검색어가 있을 때만 보인다(설정 안의 칸) */
  searchOnly?: boolean;
};

type Options = { myInfo: string; goals: boolean; isParent: boolean; isStudent: boolean; noSchool: boolean };

export const personalPages = ({ myInfo, goals, ...open }: Options): PersonalPage[] => {
  const settings = i18n.t("common:shell.settings");
  return [
    { key: "myInfo", label: i18n.t("common:shell.myInfo"), path: myInfo },
    ...(goals ? [{ key: "goals", label: i18n.t("common:shell.goals.title"), path: "/goals" }] : []),
    { key: "settings", label: settings, path: "/settings" },
    ...SETTINGS_MENU.filter(({ key }) => isSettingsMenuVisible(key, open)).map(({ key }) => ({
      key: `settings-${key}`,
      label: `${settings} > ${i18n.t(`settings:section.${key}` as const)}`,
      path: settingsMenuPath(key),
      searchOnly: true,
    })),
  ];
};
