/**
 * 소유자 화면의 탭 키와 예전 주소 해시 이름.
 * 탭 이름이 곧 주소 해시였으므로(`#학교`), 키를 나눈 뒤에도 예전 해시로 들어온 주소가 열리게 legacy로 잇는다.
 * 여기 한글은 주소에 쓰이던 값이지 화면 문구가 아니다. 화면 이름은 사전(owner:tab.*)에서 찾는다.
 */
import { ReactNode } from "react";
import i18n from "i18n";
import { TabItem } from "components/tab/tabItems";

export const OWNER_TAB_LEGACY_NAME = {
  plans: "플랜",
  academy: "아카데미",
  schools: "학교",
  users: "사용자",
  chat: "채팅",
  boards: "보드",
  site: "웹사이트",
  email: "이메일",
  ai: "AI",
  alterAudit: "Alter 감사",
  backup: "백업",
  remove: "삭제",
  seasons: "학기",
  basic: "기본 정보",
  subjects: "교과목",
  classrooms: "강의실",
  forms: "양식",
} as const;

export type OwnerTabKey = keyof typeof OWNER_TAB_LEGACY_NAME;

/** 탭 하나: 키는 주소에, 이름은 그릴 때 사전에서. */
export const ownerTab = (key: OwnerTabKey, element: ReactNode): TabItem => ({
  key,
  label: i18n.t(`owner:tab.${key}` as const),
  element,
  legacy: [OWNER_TAB_LEGACY_NAME[key]],
});
