/**
 * 화면을 옮겨 이어 가는 요청(#808).
 *
 * Alter가 "이 일은 그 화면에서 이어 하세요"라며 바로가기를 줄 때(관리자 양식 고치기, 낼 양식 쓰기)
 * 바로가기에 사용자의 원래 요청(ask)이 실려 온다. 누르면 여기에 적어 두고, 그 화면에 도착한 Alter가
 * 입력란에 채운다. 그래서 「초안 작성」만 눌러도 원래 지시대로 이어 가고, 다시 쓸 필요가 없다.
 */

const KEY = "alter:carriedAsk";
/** 바로가기를 누르고 이 시간 안에 도착한 화면에서만 채운다. */
export const CARRIED_ASK_TTL_MS = 10 * 60 * 1000;

type TCarried = { path: string; ask: string; at: number };

type TStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const store = (): TStore | null => {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
};

/** 바로가기 경로(학교 접두어 없음)와 실린 요청을 적어 둔다. */
export const rememberCarriedAsk = (
  path: string,
  ask: string,
  now = Date.now(),
  storage: TStore | null = store()
) => {
  const text = String(ask || "").trim();
  if (!storage || !path || !text) return;
  try {
    storage.setItem(KEY, JSON.stringify({ path, ask: text, at: now }));
  } catch {
    /* 저장소를 못 쓰면 채우지 않는다 */
  }
};

/** 바로가기 경로와 지금 화면 경로가 같은지(앞의 학교 접두어, 끝의 / ? # 는 무시). */
export const samePagePath = (linkPath: string, pathname: string) => {
  const clean = (p: string) => String(p || "").split(/[?#]/)[0].replace(/\/+$/, "");
  const link = clean(linkPath);
  const here = clean(pathname);
  return !!link && (here === link || here.endsWith(link));
};

/**
 * 지금 화면이 바로가기로 온 화면이면 실린 요청을 꺼낸다(한 번만). 아니면 "".
 * 시간이 지났거나 다른 화면이면 버린다.
 */
export const takeCarriedAsk = (
  pathname: string,
  now = Date.now(),
  storage: TStore | null = store()
): string => {
  if (!storage) return "";
  let row: TCarried | null = null;
  try {
    row = JSON.parse(storage.getItem(KEY) || "null");
  } catch {
    row = null;
  }
  if (!row || typeof row.ask !== "string" || typeof row.path !== "string") return "";
  if (now - Number(row.at || 0) > CARRIED_ASK_TTL_MS) {
    storage.removeItem(KEY);
    return "";
  }
  if (!samePagePath(row.path, pathname)) return "";
  storage.removeItem(KEY);
  return row.ask;
};
