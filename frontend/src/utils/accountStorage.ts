/**
 * 사람에게 딸린 것(찾은 사람·고른 학생·쓰던 글)을 브라우저에 두는 자리. 지금 로그인한 계정의 열쇠로만 읽고 쓴다.
 * 학교 공용 PC처럼 한 브라우저를 여럿이 쓰면, 주인 없는 열쇠에 둔 것은 로그아웃하거나 세션이 끊긴 뒤 다음 사람에게 보인다.
 * 로그인한 계정은 AuthProvider가 알려 준다. 계정이 없으면 읽지도 쓰지도 않는다.
 * 화면 모양 같은 기기 설정(접힘·보기 방식)은 여기에 두지 않아도 된다.
 */
const PREFIX = "altsis.account:";

let account = "";

/** 로그인한 사용자의 _id. 로그아웃하면 빈 값을 넣는다. */
export const setStorageAccount = (userId?: string | null) => {
  account = String(userId || "");
};
export const storageAccount = () => account;

export type TAccountStorage = {
  getItem: (name: string) => string | null;
  /** 두지 못하면(로그인 전, 저장소가 막히거나 참) false */
  setItem: (name: string, value: string) => boolean;
  removeItem: (name: string) => void;
};

/** 저장소는 쓸 때마다 찾는다. 막힌 브라우저에서는 읽기만 해도 오류가 난다. */
const accountStorage = (box: () => Storage): TAccountStorage => {
  const keyOf = (name: string) => `${PREFIX}${account}:${name}`;
  return {
    getItem: (name) => {
      if (!account) return null;
      try {
        return box().getItem(keyOf(name));
      } catch {
        return null; // 저장소가 막히면 기억한 것이 없는 것이다
      }
    },
    setItem: (name, value) => {
      if (!account) return false;
      try {
        box().setItem(keyOf(name), value);
        return true;
      } catch {
        return false;
      }
    },
    removeItem: (name) => {
      if (!account) return;
      try {
        box().removeItem(keyOf(name));
      } catch {
        // 저장소가 막히면 지울 것도 없다
      }
    },
  };
};

export const accountLocal = accountStorage(() => window.localStorage);
/** 이 창에서만 기억한다 */
export const accountSession = accountStorage(() => window.sessionStorage);

/** 주인 없이 두던 옛 열쇠. 누구 것인지 알 수 없어 다음 사람에게 보이지 않게 지운다. */
const OWNERLESS_LOCAL = ["commandPaletteRecent", "docsStudentPickerRecent_"];
const OWNERLESS_SESSION = ["boardChat:", "alter:pendingEvalDraft", "alter:carriedAsk", "archive.selectedRegistrations."];

export const dropOwnerlessItems = () => {
  const drop = (box: () => Storage, prefixes: string[]) => {
    try {
      const store = box();
      Object.keys(store)
        .filter((key) => prefixes.some((prefix) => key.startsWith(prefix)))
        .forEach((key) => store.removeItem(key));
    } catch {
      // 저장소가 막힌 브라우저에는 남은 것도 없다
    }
  };
  drop(() => window.localStorage, OWNERLESS_LOCAL);
  drop(() => window.sessionStorage, OWNERLESS_SESSION);
};
