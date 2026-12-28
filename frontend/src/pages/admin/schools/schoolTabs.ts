/**
 * 학교 관리 화면의 탭이 쓰는 주소 해시 이름(화면 문구 아님).
 * 서버(Alter 도구의 링크)와 목표 화면이 `/admin/schools/<id>#목표`처럼 이 이름으로 링크를 걸고,
 * Alter가 읽는 화면 이름도 이 해시라서 화면 언어와 무관하게 그대로 둔다.
 * 화면에 보이는 이름은 사전(admin:schools.tab.<key>)에서 찾는다.
 */
export const SCHOOL_TAB_HASH = {
  seasons: "학기",
  records: "기록",
  users: "사용자",
  features: "기능",
  notifications: "알림",
  boards: "보드",
  drive: "자료",
  ai: "AI",
  links: "링크",
  logo: "로고",
  goals: "목표",
  dashboard: "대시보드",
  remove: "삭제",
} as const;

/** 「켜고 끄기」로 모은 옛 탭의 이름. 이미 나간 링크를 그리로 넘긴다 */
export const SCHOOL_FEATURES_LEGACY = ["채팅", "학부모"];
