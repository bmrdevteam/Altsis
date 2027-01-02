/** Altsis 페이지의 주소. 로그인했든 아니든 늘 맨 앞 안내 자리(/guide) 아래에 있다. */
import { GUIDE_DOC_QUERY, guideBaseFromPathname, guideHref } from "pages/guide/guidePath";
import { TDocLink } from "./guideSections";

export const ALTSIS_PAGES = ["features", "learn", "templates", "news", "start"] as const;
export type TAltsisPage = (typeof ALTSIS_PAGES)[number];

/** Altsis 페이지의 첫 주소 */
export const ALTSIS_BASE = "/guide";
/** Altsis 페이지 안에서 읽는 안내 문서. 같은 문서라도 앱에서 열면 앱 안(/guide?doc=)에서 보인다 */
export const SITE_DOCS_BASE = `${ALTSIS_BASE}/docs`;
export const isSiteDocs = (pathname: string) => pathname.replace(/\/+$/, "") === SITE_DOCS_BASE;

export const pageHref = (base: string, page?: TAltsisPage, id = "") => `${base}${page ? `/${page}` : ""}${id ? `#${id}` : ""}`;

/** 주소가 가리키는 쪽. 안내 자리의 첫 주소면 null(첫 페이지), 모르는 이름이면 undefined */
export const pageOfPath = (pathname: string): TAltsisPage | null | undefined => {
  const base = guideBaseFromPathname(pathname);
  const name = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\/+|\/+$/g, "") : "";
  return name ? ALTSIS_PAGES.find((page) => page === name) : null;
};

/** 앱의 메뉴 없이 따로 여는 Altsis 페이지의 주소인가. 앱에서 연 문서(/guide?doc=)는 앱 안에서 보인다 */
export const isAltsisPageUrl = (pathname: string, search: string) =>
  isSiteDocs(pathname) || ((pathname === ALTSIS_BASE || pathname.startsWith(`${ALTSIS_BASE}/`)) && !new URLSearchParams(search).has(GUIDE_DOC_QUERY));

/** 문서 사이 링크를 화면 주소로: 강의와 기능은 그 쪽의 자리, 나머지는 안내 문서 */
export const docLinkHref = (base: string, { path, id }: TDocLink) => {
  const key = path.replace(/^(?:\.\.?\/)+/, "");
  if (key.startsWith("learn/")) return pageHref(base, "learn", id);
  if (key.startsWith("features/")) return pageHref(base, "features", id);
  return guideHref(SITE_DOCS_BASE, key, id ? `#${id}` : "");
};

/** 새 소식이 가리키는 곳: 「learn#signup」, 「features」 */
export const newsHref = (base: string, to: string) => {
  const [name, id] = to.split("#");
  const page = ALTSIS_PAGES.find((one) => one === name);
  return page ? pageHref(base, page, id) : "";
};

/**
 * 첫 페이지(떼어 놓은 iframe) 안의 링크 가운데 앱에서 여는 것. 첫 페이지는 바꿔 끼울 수 있는 문서라 정해 둔 자리만 연다.
 * @returns 지금 화면의 안내 자리로 바꾼 주소. 열지 않는 주소면 null
 */
export const innerHref = (base: string, href: string): string | null => {
  const url = new URL(href, "http://local.invalid");
  if (url.origin !== "http://local.invalid") return null;
  if (url.pathname === "/login") return "/login";
  if (isSiteDocs(url.pathname) || (url.pathname === ALTSIS_BASE && url.searchParams.has(GUIDE_DOC_QUERY))) return `${SITE_DOCS_BASE}${url.search}${url.hash}`;
  const page = pageOfPath(url.pathname);
  if (!url.pathname.startsWith("/guide") || page === undefined) return null;
  return `${pageHref(base, page ?? undefined)}${url.search}${url.hash}`;
};
