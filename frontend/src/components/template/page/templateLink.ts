/** 템플릿 하나를 가리키는 주소. 보드 목록이 이 주소를 보고 템플릿 창을 연다. */
const KEY = "template";
export const templatePath = (id: string): string => `/boards?${KEY}=${encodeURIComponent(id)}`;
export const linkedTemplate = (search: string): string | null => new URLSearchParams(search).get(KEY);

/** 소개 페이지에서 고른 템플릿. 로그인하고 나서 열려고 이 창에 잠시 적어 둔다 */
const PENDING_KEY = "altsis.template";
const MAX_AGE_MS = 10 * 60 * 1000;

export const rememberTemplate = (id: string, now = Date.now()) => {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ id, at: now }));
  } catch {
    // 저장소를 못 쓰면 로그인한 뒤 템플릿 창에서 찾으면 된다
  }
};

/** 적어 둔 템플릿을 여는 주소(한 번만). 없거나 10분이 지났으면 "" */
export const pendingTemplatePath = (now = Date.now()): string => {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return "";
    sessionStorage.removeItem(PENDING_KEY);
    const { id, at } = JSON.parse(raw);
    return typeof id === "string" && id && now - Number(at) <= MAX_AGE_MS ? templatePath(id) : "";
  } catch {
    return "";
  }
};
