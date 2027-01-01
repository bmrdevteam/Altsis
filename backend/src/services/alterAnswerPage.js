/**
 * 답이 말한 메뉴 길과 붙는 화면 바로가기를 맞춘다.
 *
 * 바로가기는 읽은 안내 문서마다 하나로 정해져 있어, 「보드 › 할 일」로 가라고 답하면서 목표 화면을 열고(목표 안내를 읽어서),
 * 「수업 › 담당 수업」이라 답하면서 시간표 탭을 열었다(2026-12-31 피클 118묶음). 답에 처음 나온 길이 아는 화면이면 그 화면으로 바꾼다.
 * 모르는 길이면 안내가 정한 바로가기를 그대로 둔다. 이름은 안내 문서가 쓰는 메뉴·탭 이름이다.
 */
import { canSeePage, DRIVE_PATH, guideDocPath, GUIDE_LINK_MAP, openPagePath } from "./alterGuideLinks.js";

const STEP = "›";
/**
 * 학교 관리의 탭. 이름은 화면의 탭 이름이고 해시는 frontend/src/pages/admin/schools/schoolTabs.ts의 것이다.
 * 「기록 화면 열어 줘」는 관리의 탭이 아니라 기록 메뉴라, 「관리」까지 말했을 때만 가리킨다(menuSaid).
 */
const ADMIN_TABS = { 학기: "학기", 기록: "기록", 사용자: "사용자", 링크: "링크", 로고: "로고", "켜고 끄기": "기능", 보드: "보드", AI: "AI", 목표: "목표", 알림: "알림", 대시보드: "대시보드" };
/** 학원 설정이나 권한에 따라 보이는 탭(frontend/src/pages/admin/schools/Pid.tsx). 바로가기가 빠져 「관리 › 삭제 화면 열어 줘」에 넘김을 물었다(#3223 136묶음). */
const HIDDEN_ADMIN_TABS = {
  "드라이브 용량": { hash: "자료", open: ({ school }) => school?.academyFeatures?.driveEnabled !== false },
  삭제: { hash: "삭제", open: ({ user }) => user?.auth === "admin" },
};
const always = () => true;
const adminScreens = Object.fromEntries(
  [...Object.entries(ADMIN_TABS).map(([name, hash]) => [name, { hash, open: always }]), ...Object.entries(HIDDEN_ADMIN_TABS)].map(([name, { hash, open }]) => [
    `관리${STEP}${name}`,
    { path: ({ school }) => `/admin/schools/${school._id}#${hash}`, open: (who) => Boolean(who.school?._id) && open(who), menuSaid: true },
  ]),
);
/** 설정 › Alter의 탭(frontend/src/pages/settings/settingsTab.ts ALTER_TABS). 학생과 소속 학교가 없는 계정에는 이 메뉴가 없다. */
const ALTER_TABS = { 기억: "memory", 스킬: "skills", "예약 실행": "routine", "구글 연결": "connections", "AI 앱 연결": "mcp" };
const hasAlterMenu = ({ school, registration }) => Boolean(school) && registration?.role !== "student";
const SCREENS = {
  "수업›시간표": { path: "/courses#timetable" },
  "수업›수강 현황": { path: "/courses#enrolled" },
  "수업›개설 수업": { path: "/courses#created" },
  "수업›담당 수업": { path: "/courses#mentoring", open: ({ registration }) => registration?.role === "teacher" },
  "수업›수강 신청": { path: "/courses/enroll", open: ({ registration }) => Boolean(registration?.permissionEnrollmentV2) },
  "수업›전체 목록": { path: "/courses/list" },
  "수업›수업 개설": { path: "/courses/design" },
  "수업›강의실 현황": { path: "/courses/classrooms" },
  "보드›할 일": { path: "/boards#todos" },
  "보드›드라이브": { path: DRIVE_PATH },
  "문서›결재": { path: "/docs#approvals", open: ({ registration }) => registration?.role === "teacher", tabOnly: true },
  "양식›시간표": { path: "/forms#시간표" },
  "양식›강의계획서": { path: "/forms#강의계획서" },
  "양식›출력 양식": { path: "/forms#출력" },
  "양식›출력": { path: "/forms#출력" },
  "설정›사용자 정보": { path: "/settings" },
  "설정›알림": { path: "/settings?tab=notification" },
  "설정›테마": { path: "/settings?tab=theme" },
  "설정›앱 설치": { path: "/settings?tab=app" },
  ...Object.fromEntries(Object.entries(ALTER_TABS).map(([name, tab]) => [`설정${STEP}Alter${STEP}${name}`, { path: `/settings?tab=${tab}`, open: hasAlterMenu }])),
  ...adminScreens,
};

/** SCREENS의 한 자리로 가는 바로가기. 이 사람이 열 수 없으면 null */
const linkTo = (said, who) => {
  const screen = SCREENS[said];
  if (screen.open && !screen.open(who)) return null;
  const path = typeof screen.path === "function" ? screen.path(who) : screen.path;
  const page = path === DRIVE_PATH ? path : path.split(/[#?]/)[0];
  const title = screen.menuSaid ? said.split(STEP).join(` ${STEP} `) : said.slice(said.lastIndexOf(STEP) + 1);
  return canSeePage(page, who) ? { kind: "page", title, path } : null;
};

/** 답에 처음 나온 메뉴 길(「**수업 › 담당 수업 › 평가**」)이 가리키는 화면. 모르는 길이거나 이 사람이 열 수 없으면 null */
export const answerPage = (text, who = {}) => {
  const plain = String(text || "").replace(/[*「」]/g, "").replace(/\s*›\s*/g, STEP);
  const at = plain.indexOf(STEP);
  if (at < 0) return null;
  const said = Object.keys(SCREENS).find((name) => plain.startsWith(name, at - name.indexOf(STEP)));
  return said ? linkTo(said, who) : null;
};

const squash = (text) => String(text || "").replace(/[^\p{L}\p{N}]+/gu, "");
/** 그 이름으로 부를 수 있는 자리들. 「시간표」처럼 두 메뉴에 있는 이름이면 둘 다. 결재는 보드의 할 일에도 있어, 「결재 화면」은 정하지 않고 「결재 탭」만 문서의 탭이다. */
const placesOf = (wanted, tab) =>
  Object.keys(SCREENS).filter((key) => {
    const steps = key.split(STEP).map(squash);
    const [menu, name] = [steps[0], steps.at(-1)];
    return (wanted === name && !SCREENS[key].menuSaid && (tab || !SCREENS[key].tabOnly)) || wanted === menu + name || wanted === name + menu;
  });

/** 「알림 화면」은 받은 알림을 모아 보는 곳이고, 받을 것을 고르는 곳은 「알림 설정」이다(#3223 169묶음). */
const BELL = { title: "알림", path: "/notifications" };
/** 권한은 따로 화면이 없고 학기를 열어야 보인다. 아카데미의 학교 목록이 열렸다(#3223 168묶음). */
const PERMISSION = "권한 설정";
const PERMISSION_TAB = `관리${STEP}학기`;

/**
 * 사람이 부른 이름과 같은 화면. 「수강 현황」·「수업 수강 현황」·「테마 설정」은 메뉴 안의 탭이고 「양식」은 메뉴 자체다.
 * 안내를 읽혀 고르게 하면 「수강 현황 화면 열어 줘」에 목표 안내의 같은 이름 줄을 읽고 목표 화면을 열었다(#3223 121묶음).
 * @param {{ tab?: boolean }} [asked] tab: 「○○ 탭」이라고 불렀다
 * @returns {{ kind: "page", title: string, path: string } | null} 이름이 꼭 같은 화면이 없거나 이 사람이 열 수 없으면 null
 */
export const pageNamed = (name, who = {}, { tab = false } = {}) => {
  const wanted = squash(name);
  if (!wanted) return null;
  if (wanted === BELL.title) return canSeePage(BELL.path, who) ? { kind: "page", ...BELL } : null;
  if (wanted === squash(PERMISSION)) return linkTo(PERMISSION_TAB, who);
  const places = placesOf(wanted, tab);
  if (places.length) return places.map((said) => linkTo(said, who)).find(Boolean) || null;
  const menu = Object.values(GUIDE_LINK_MAP).find((page) => page.pagePath && squash(page.pageTitle) === wanted);
  const path = menu && openPagePath(menu.pagePath, who);
  return path ? { kind: "page", title: menu.pageTitle, path } : null;
};

/** 안내의 전체 목차. 메뉴에 없는 화면이라 안내 스킬도 에이전트도 찾지 못했다(#3223 137묶음). */
export const guideContentsPage = () => ({ kind: "page", title: `안내 ${STEP} 전체 목차`, path: guideDocPath("INDEX.md") });

/** 그 이름의 화면이 있는데 이 사람에게는 닫혀 있으면 그 길(「수업 › 수강 신청」). 안내 하나만 읽은 답이 「그런 화면은 없다」고 하지 않게 알려 준다(#3223 123묶음). */
export const closedPlace = (name, who = {}) => {
  const places = placesOf(squash(name), true);
  return places.length && !places.some((said) => linkTo(said, who)) ? places[0].split(STEP).join(` ${STEP} `) : "";
};

/** 길을 「›」로 잇지 않고 「보드의 드라이브 탭」처럼 말한 답: 안내가 정한 화면에 있는 탭을 처음 말한 것이 가리킨다(#3223 119묶음). */
const TABS = {
  "/boards": { "드라이브 탭": DRIVE_PATH, "할 일 탭": "/boards#todos" },
  "/forms": { "출력 양식 탭": "/forms#출력", "출력 탭": "/forms#출력", "강의계획서 탭": "/forms#강의계획서", "시간표 탭": "/forms#시간표" },
  "/courses": { "담당 수업 탭": "/courses#mentoring", "수강 현황 탭": "/courses#enrolled", "개설 수업 탭": "/courses#created", "시간표 탭": "/courses#timetable" },
};
const onTab = (text, link, who) => {
  const plain = String(text || "").replace(/[*「」]/g, "");
  const [near] = Object.entries(TABS[link.path] || {}).map(([name, path]) => ({ name, path, at: plain.indexOf(name) })).filter((one) => one.at >= 0).sort((a, b) => a.at - b.at);
  return near && !(near.path === DRIVE_PATH && !canSeePage(DRIVE_PATH, who)) ? { ...link, title: near.name.slice(0, near.name.lastIndexOf(" ")), path: near.path } : link;
};

/** 안내를 읽고 쓴 답의 바로가기. 안내를 읽지 않은 답에는 붙이지 않는다. */
export const linksForAnswer = (text, links = [], who = {}) => {
  const page = links.some((link) => link.kind === "guide") ? answerPage(text, who) : null;
  return page ? [page, ...links.filter((link) => link.kind !== "page")] : links.map((link) => (link.kind === "page" ? onTab(text, link, who) : link));
};
