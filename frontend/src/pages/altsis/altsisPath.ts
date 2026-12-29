/** Altsis 페이지의 주소. 안내 자리(/guide, 로그인한 화면에서는 /<학원>/<학교>/guide) 아래에 있다. */
import { guideBaseFromPathname, guideHref } from "pages/guide/guidePath";
import { TDocLink } from "./guideSections";

export const ALTSIS_PAGES = ["features", "learn", "news", "start"] as const;
export type TAltsisPage = (typeof ALTSIS_PAGES)[number];

export const pageHref = (base: string, page?: TAltsisPage, id = "") => `${base}${page ? `/${page}` : ""}${id ? `#${id}` : ""}`;

/** 주소가 가리키는 쪽. 안내 자리의 첫 주소면 null(첫 페이지), 모르는 이름이면 undefined */
export const pageOfPath = (pathname: string): TAltsisPage | null | undefined => {
  const base = guideBaseFromPathname(pathname);
  const name = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\/+|\/+$/g, "") : "";
  return name ? ALTSIS_PAGES.find((page) => page === name) : null;
};

/** 문서 사이 링크를 화면 주소로: 강의와 기능은 그 쪽의 자리, 나머지는 안내 문서 */
export const docLinkHref = (base: string, { path, id }: TDocLink) => {
  const key = path.replace(/^(?:\.\.?\/)+/, "");
  if (key.startsWith("learn/")) return pageHref(base, "learn", id);
  if (key.startsWith("features/")) return pageHref(base, "features", id);
  return guideHref(base, key, id ? `#${id}` : "");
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
  const page = pageOfPath(url.pathname);
  if (!url.pathname.startsWith("/guide") || page === undefined) return null;
  return `${pageHref(base, page ?? undefined)}${url.search}${url.hash}`;
};
