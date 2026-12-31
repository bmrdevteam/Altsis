/**
 * 로그인 화면을 거친 뒤 열려던 주소로 돌아가기(#2667).
 * 열려던 주소는 로그인 주소의 `next`에 싣는다. 이 기기에 저장하지 않으므로 창을 닫으면 사라진다.
 * 스스로 로그아웃한 사람의 주소는 싣지 않는다(공용 PC에서 다음 사람에게 넘어가지 않게).
 */
type Place = { pathname: string; search?: string; hash?: string };

/** 그 학원 안의 화면 주소만 돌아갈 곳으로 본다. 다른 사이트나 다른 학원, 로그인 화면이면 undefined. */
const ownPath = (path: string | null, academyId: string): string | undefined => {
  if (!path || !academyId) return undefined;
  let url: URL;
  try {
    url = new URL(path, window.location.origin);
  } catch {
    return undefined;
  }
  if (url.origin !== window.location.origin) return undefined;
  const [academy, page] = url.pathname.split("/").filter(Boolean);
  if (academy !== encodeURIComponent(academyId) || !page) return undefined;
  if (page === "login" || page === "reset-password") return undefined;
  return `${url.pathname}${url.search}${url.hash}`;
};

/** 로그인 주소에 열려던 주소를 싣는다. 돌아갈 곳이 아니면 로그인 주소 그대로다. */
export const loginPathWithReturn = (loginPath: string, academyId: string, place: Place): string => {
  const next = ownPath(`${place.pathname}${place.search ?? ""}${place.hash ?? ""}`, academyId);
  return next ? `${loginPath}?next=${encodeURIComponent(next)}` : loginPath;
};

/** 로그인한 뒤 갈 주소. 돌아갈 곳이 없으면 첫 화면이다. */
export const pathAfterLogin = (academyId: string, search: string = window.location.search): string =>
  ownPath(new URLSearchParams(search).get("next"), academyId) ?? "/";
