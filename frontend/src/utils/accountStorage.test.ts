import { accountLocal, accountSession, dropOwnerlessItems, setStorageAccount } from "./accountStorage";

describe("계정마다 따로 두는 저장소", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => setStorageAccount(null));

  test.each([
    ["이 기기", accountLocal],
    ["이 창", accountSession],
  ])("%s: 쓴 계정만 읽고 지운다", (_name, store) => {
    setStorageAccount("a");
    expect(store.setItem("memo", "가")).toBe(true);
    setStorageAccount("b");
    expect(store.getItem("memo")).toBeNull();
    store.removeItem("memo");
    setStorageAccount("a");
    expect(store.getItem("memo")).toBe("가");
    store.removeItem("memo");
    expect(store.getItem("memo")).toBeNull();
  });

  test("로그인한 계정이 없으면 읽지도 쓰지도 않는다", () => {
    expect(accountLocal.setItem("memo", "가")).toBe(false);
    expect(accountLocal.getItem("memo")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  test("주인 없이 남은 옛 기록만 지우고, 임시글과 설정은 둔다", () => {
    const keep = ["editor-draft-u1-b1-new", "alt-form-response-u1-f1-new", "alter.webDoc.store:일기", "appTheme"];
    for (const key of ["commandPaletteRecent", "docsStudentPickerRecent_s", ...keep]) localStorage.setItem(key, "1");
    for (const key of ["boardChat:draft:r1", "alter:pendingEvalDraft", "alter:carriedAsk", "archive.selectedRegistrations.s1", "altsis.oauthConsent"])
      sessionStorage.setItem(key, "1");
    setStorageAccount("u1");
    accountLocal.setItem("commandPaletteRecent", "[]");
    dropOwnerlessItems();
    expect(Object.keys(localStorage).sort()).toEqual([...keep, "altsis.account:u1:commandPaletteRecent"].sort());
    expect(Object.keys(sessionStorage)).toEqual(["altsis.oauthConsent"]);
  });
});
