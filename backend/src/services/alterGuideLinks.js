/**
 * 검색된 안내 문서 → 화면/안내 바로가기 (모델이 URL을 만들지 않음)
 */
import { cleanSay, saidOf } from "../alter/core/say.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { namedRecordItem } from "./schoolRecordItems.js";

/** 안내의 전체 목차. `?doc=`가 없으면 Altsis 페이지가 열린다(frontend/src/pages/altsis/GuidePlace.tsx) */
const GUIDE_INDEX_PATH = "/guide?doc=";

/** 안내 문서 키 → /guide?doc= 경로 */
export const guideDocPath = (key) => {
  let p = String(key || "").replace(/\.md$/i, "");
  if (!p || p === "INDEX" || p === "README") return GUIDE_INDEX_PATH;
  if (p.endsWith("/README")) p = p.slice(0, -"/README".length);
  if (!p) return GUIDE_INDEX_PATH;
  return `/guide?doc=${encodeURIComponent(p)}`;
};

export const isSafeAppPath = (path) => {
  const p = String(path || "");
  if (!p.startsWith("/") || p.startsWith("//")) return false;
  if (p.includes("://") || p.includes("\\") || p.includes("\0")) return false;
  return p.length <= 200;
};

/**
 * @typedef {{ pagePath?: string, pageTitle?: string, guideTitle: string }} GuideLinkSpec
 */

export const DRIVE_PATH = "/boards#materials";

const MENU_GUIDE = "user-guide/where-to-find.md";

/** @type {Record<string, GuideLinkSpec>} */
export const GUIDE_LINK_MAP = {
  "INDEX.md": { guideTitle: "안내 목차" },
  "user-guide/README.md": { guideTitle: "안내: 사용자 가이드" },
  "user-guide/docs.md": {
    pagePath: "/docs",
    pageTitle: "문서",
    guideTitle: "안내: 문서",
  },
  "user-guide/boards.md": {
    pagePath: "/boards",
    pageTitle: "보드",
    guideTitle: "안내: 보드",
  },
  "user-guide/archive.md": {
    pagePath: "/archive",
    pageTitle: "기록",
    guideTitle: "안내: 기록",
  },
  "user-guide/evaluation.md": {
    pagePath: "/courses",
    pageTitle: "수업",
    guideTitle: "안내: 평가",
  },
  "user-guide/calendar.md": {
    pagePath: "/",
    pageTitle: "일정",
    guideTitle: "안내: 일정",
  },
  "user-guide/goals.md": {
    pagePath: "/goals",
    pageTitle: "목표",
    guideTitle: "안내: 목표",
  },
  "user-guide/courses.md": {
    pagePath: "/courses",
    pageTitle: "수업",
    guideTitle: "안내: 수업",
  },
  "user-guide/chat.md": { guideTitle: "안내: 채팅" },
  "user-guide/notifications.md": { guideTitle: "안내: 알림" },
  "user-guide/settings.md": {
    pagePath: "/settings",
    pageTitle: "설정",
    guideTitle: "안내: 설정",
  },
  "user-guide/where-to-find.md": { guideTitle: "안내: 메뉴 위치" },
  "user-guide/attendance.md": { pagePath: "/courses", pageTitle: "수업", guideTitle: "안내: 출석부" },
  "user-guide/forms.md": { pagePath: "/boards", pageTitle: "보드", guideTitle: "안내: 활동" },
  "user-guide/writing.md": { pagePath: "/boards", pageTitle: "보드", guideTitle: "안내: 글과 문서 쓰기" },
  "user-guide/drive.md": { pagePath: DRIVE_PATH, pageTitle: "드라이브", guideTitle: "안내: 드라이브와 외부 공유" },
  "user-guide/approval.md": { pagePath: "/boards", pageTitle: "보드", guideTitle: "안내: 결재" },
  "user-guide/alter.md": { guideTitle: "안내: Alter" },
  "user-guide/alter-skills.md": { guideTitle: "안내: 스킬" },
  "user-guide/alter-schedule.md": { guideTitle: "안내: 예약 실행" },
  "user-guide/student.md": { guideTitle: "안내: 학생의 한 학기" },
  "user-guide/parent.md": { guideTitle: "안내: 학부모가 보는 화면" },
  "admin-guide/templates.md": { pagePath: "/forms", pageTitle: "양식", guideTitle: "안내: 템플릿" },
  "admin-guide/record-forms.md": { pagePath: "/admin/schools/list", pageTitle: "학교 관리", guideTitle: "안내: 학생 기록 양식" },
  "admin-guide/print-forms.md": { pagePath: "/forms", pageTitle: "양식", guideTitle: "안내: 출력 문서" },
  "admin-guide/approval-lines.md": { pagePath: "/boards", pageTitle: "보드", guideTitle: "안내: 결재선" },
  "admin-guide/ai-settings.md": { pagePath: "/admin/schools/list", pageTitle: "학교 관리", guideTitle: "안내: AI와 사용량" },
  "admin-guide/backup.md": { guideTitle: "안내: 백업과 복구" },
  "admin-guide/privacy.md": { guideTitle: "안내: 개인정보와 보안" },
  "admin-guide/README.md": { guideTitle: "안내: 관리자 가이드" },
  "admin-guide/form-management.md": {
    pagePath: "/forms",
    pageTitle: "양식",
    guideTitle: "안내: 양식 관리",
  },
  "admin-guide/school-management.md": {
    pagePath: "/admin/schools/list",
    pageTitle: "학교 관리",
    guideTitle: "안내: 학교 관리",
  },
  "admin-guide/user-management.md": {
    pagePath: "/admin/users",
    pageTitle: "사용자",
    guideTitle: "안내: 사용자 관리",
  },
  "admin-guide/academy-management.md": {
    pagePath: "/admin/schools/list",
    pageTitle: "아카데미 관리",
    guideTitle: "안내: 아카데미",
  },
  "admin-guide/season-management.md": {
    pagePath: "/admin/schools/list",
    pageTitle: "학기 관리",
    guideTitle: "안내: 학기",
  },
  "admin-guide/permission-settings.md": {
    pagePath: "/admin/schools/list",
    pageTitle: "권한 설정",
    guideTitle: "안내: 권한",
  },
  "getting-started/adoption.md": { guideTitle: "안내: 도입" },
  "getting-started/books.md": { guideTitle: "안내: 책자" },
  "getting-started/README.md": { guideTitle: "안내: 시작하기" },
  "getting-started/requirements.md": { guideTitle: "안내: 요구사항" },
  "getting-started/installation.md": { guideTitle: "안내: 설치" },
  "getting-started/initial-setup.md": { guideTitle: "안내: 초기 설정" },
  "getting-started/quick-start.md": { guideTitle: "안내: 빠른 시작" },
};

const MAX_APP_LINKS = 4;
const CLOSEST_DOCS = 2;
const MAX_WEB_LINKS = 5;

const httpsSource = (path) => /^https:\/\/\S+$/i.test(path) && path.length <= 500;

/** 아카데미 관리자에게만 열리는 관리 화면. 화면 길(frontend/src/routes/RouterPage.tsx의 RequireAuth)과 같은 목록이고, 어긋나면 alterGuideLinks.test.js가 떨어진다. */
const ACADEMY_ADMIN_PAGES = ["/admin/backup", "/admin/email", "/admin/users", "/admin/plans"];
const isAcademyAdminPage = (pagePath) => ACADEMY_ADMIN_PAGES.some((page) => pagePath === page || pagePath.startsWith(`${page}/`));

export const canSeePage = (pagePath, { user, school, registration } = {}) => {
  const auth = user?.auth;
  const role = registration?.role;
  const hasReg = !!registration;
  const schoolMgr = isSchoolManager(user, school?._id || school);
  if (auth === "owner") return false;

  if (pagePath === "/docs" || pagePath.startsWith("/courses")) {
    if (!hasReg) return false;
  }
  if (pagePath === "/archive" || pagePath === "/myArchive") {
    if (!hasReg) return false;
  }
  if (pagePath === DRIVE_PATH && school?.academyFeatures?.driveEnabled === false) return false;
  if (pagePath === "/boards" || pagePath === DRIVE_PATH) {
    if (
      school?.boardEnabled === false ||
      school?.academyFeatures?.boardEnabled === false
    ) {
      return false;
    }
  }
  if (pagePath === "/goals") {
    if (school?.goalsEnabled === false) {
      return schoolMgr;
    }
  }
  if (pagePath === "/courses/design") {
    if (role === "student") return false;
    if (auth !== "admin" && !schoolMgr && !registration?.permissionSyllabusV2) {
      return false;
    }
  }
  if (
    pagePath === "/forms" ||
    pagePath.startsWith("/admin/")
  ) {
    if (auth !== "admin" && (!schoolMgr || isAcademyAdminPage(pagePath))) return false;
  }
  return true;
};

/** 학교 관리자에게는 닫힌 화면 대신, 같은 일을 하는 학교 관리의 탭 */
const SCHOOL_TAB_INSTEAD = { "/admin/users": "사용자" };

/** 이 사람이 열 수 있는 그 화면의 길. 열 수 없으면 null */
export const openPagePath = (pagePath, who = {}) => {
  if (canSeePage(pagePath, who)) return pagePath;
  const tab = SCHOOL_TAB_INSTEAD[pagePath];
  const schoolId = who.school?._id;
  return tab && schoolId && isSchoolManager(who.user, schoolId) ? `/admin/schools/${schoolId}#${tab}` : null;
};

const pagePathForKey = (key, message) => {
  const spec = GUIDE_LINK_MAP[key];
  if (!spec?.pagePath) return null;
  if (
    key === "user-guide/courses.md" &&
    /(개설|강의계획서)/.test(String(message || ""))
  ) {
    return "/courses/design";
  }
  if (key === "user-guide/archive.md") {
    return null;
  }
  return spec.pagePath;
};

const archivePagePath = (registration) =>
  registration?.role === "student" ? "/myArchive" : "/archive";

/**
 * @param {Array<{ key?: string }>} hits
 * @param {{ user?: object, school?: object, registration?: object, message?: string, closest?: boolean }} [ctx]
 *   closest: 화면은 첫 안내(메뉴 위치 안내는 건너뜀)의 것만, 안내 문서는 앞의 둘만 붙인다.
 * @returns {Array<{ kind: "page"|"guide", title: string, path: string }>}
 */
export const buildAlterGuideLinks = (hits, ctx = {}) => {
  const keys = [];
  for (const hit of Array.isArray(hits) ? hits : []) {
    const key = String(hit?.key || "");
    if (!key || keys.includes(key)) continue;
    keys.push(key);
  }

  const { user, school, registration, message } = ctx;
  if (ctx.closest) keys.splice(CLOSEST_DOCS); // 챗봇: 물음에 맞는 앞의 안내만. 스친 안내의 화면(권한 설정·양식)이 붙었다(#3223 110묶음)
  const nearest = keys.find((key) => key !== MENU_GUIDE); // 메뉴 위치 안내에는 제 화면이 없다. 그것이 첫째면 다음 안내의 화면을 붙인다(#3223 115묶음)
  const out = [];
  const seen = new Set();

  const push = (kind, title, path) => {
    if (!isSafeAppPath(path)) return;
    const id = `${kind}:${path}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({
      kind,
      title: String(title || "").slice(0, 40),
      path,
    });
  };

  for (const key of keys) {
    if (out.length >= MAX_APP_LINKS) break;
    const spec = GUIDE_LINK_MAP[key] || {
      guideTitle: "안내",
    };
    let pagePath = pagePathForKey(key, message);
    let pageTitle = spec.pageTitle;
    if (key === "user-guide/archive.md") {
      const item = registration?.role === "student" ? "" : namedRecordItem({ school, registration, manager: isSchoolManager(user, school?._id), message });
      pagePath = item ? `/archive/${item}` : archivePagePath(registration);
      pageTitle = item || "기록";
    }
    if (pagePath === "/courses/design") pageTitle = "수업 개설";
    if (pagePath === "/goals" && school?.goalsEnabled === false) {
      const schoolId = school?._id ? String(school._id) : "";
      if (schoolId && isSchoolManager(user, schoolId)) {
        pagePath = `/admin/schools/${schoolId}#목표`;
        pageTitle = "목표 설정";
      }
    }
    const openPath = pagePath && !(ctx.closest && key !== nearest) ? openPagePath(pagePath, ctx) : null;
    if (openPath) push("page", pageTitle || "화면", openPath);
    push("guide", spec.guideTitle || "안내", guideDocPath(key));
  }

  return out.slice(0, MAX_APP_LINKS);
};

/**
 * 저장·응답용 링크 정규화
 * @param {unknown} links
 */
/**
 * 도구가 "이 일은 그 화면에서 이어 하라"고 낸 바로가기(continues: true)에 사용자의 원래 요청을 싣는다(#808).
 * 바로가기를 누르면 그 화면의 Alter 입력란에 요청이 채워져, 다시 쓰지 않고 이어 간다. 도구는 요청 글을 모르니
 * 이 계약으로 한곳에서 붙인다.
 */
export const carryAsk = (link, message) => {
  if (!link || typeof link !== "object" || !link.continues) return link;
  const { continues, ...rest } = link;
  const ask = String(message || "").trim();
  return ask ? { ...rest, ask } : rest;
};

/** 바로가기에 실어 보내는 원래 요청 길이 한도. */
export const MAX_LINK_ASK = 500;

/** screen: 화면에 보낼 목록이면 서버 틀로 만든 이름의 종류를 알아봐 옆에 싣는다. 도구 결과(Alter가 읽는 글)에는 싣지 않는다. */
export const normalizeAlterGuideLinks = (links, { screen = false } = {}) => {
  const rows = Array.isArray(links) ? links : [];
  const out = [];
  const seen = new Set();
  let app = 0;
  let web = 0;
  for (const row of rows) {
    const title = String(row?.title || "").trim().slice(0, 40);
    const path = String(row?.path || "").trim();
    if (row?.kind === "web") {
      if (!title || !httpsSource(path) || web >= MAX_WEB_LINKS) continue;
      const id = `web:${path}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ kind: "web", title, path });
      web += 1;
      continue;
    }
    const kind = row?.kind === "page" || row?.kind === "guide" ? row.kind : "";
    if (!kind || !title || !isSafeAppPath(path) || app >= MAX_APP_LINKS) continue;
    const id = `${kind}:${path}`;
    if (seen.has(id)) continue;
    seen.add(id);
    // 화면을 옮겨 이어 갈 요청(#808): 그 화면의 Alter 입력란에 미리 채울 원래 요청. 화면 바로가기에만 둔다.
    const ask = kind === "page" && typeof row?.ask === "string" ? row.ask.trim().slice(0, MAX_LINK_ASK) : "";
    // 이름이 서버 틀로 만든 글(「○○ 열기」, core/say.js openTitle)이면 그 종류를 옆에 싣는다(다른 언어 화면용). 잘린 이름은 싣지 않는다.
    const said = cleanSay(row?.i18n) || (screen && String(row?.title || "").trim() === title ? saidOf(title) : undefined);
    out.push({ kind, title, path, ...(ask ? { ask } : {}), ...(said && !said.parts ? { i18n: said } : {}) });
    app += 1;
  }
  return out;
};
