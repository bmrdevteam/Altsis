import {
  WEB_DOC_STORE_MAX,
  WEB_DOC_STORE_MESSAGE,
  readWebDocStore,
  saveWebDocStore,
  storeFromMessage,
  webDocStoreKey,
  withStorageBridge,
} from "./webDocStorage";
import { setStorageAccount } from "utils/accountStorage";
import { writeActiveConversation } from "./activeConversation";
import { lockDownHtml } from "./webDoc";

// 2026-12-18 시험 서버: 「성경 읽기 앱」 체크표 탭이 비었다. 막힌 창(같은 출처 없음)에서 localStorage를 만지면
// 오류가 나 스크립트가 멈췄다.
const APP = "<!doctype html><html><body><script>localStorage.setItem('read','창세기 1장')</script></body></html>";

/** 끼운 스크립트를 저장소가 막힌 가짜 창에서 돌린다. */
const runBridge = (html: string) => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  const posted: unknown[] = [];
  const win: Record<string, unknown> = {};
  const blocked = () => {
    throw new Error("SecurityError: sandboxed");
  };
  Object.defineProperty(win, "localStorage", { configurable: true, get: blocked });
  Object.defineProperty(win, "sessionStorage", { configurable: true, get: blocked });
  // eslint-disable-next-line no-new-func
  new Function("window", "parent", script)(win, { postMessage: (data: unknown) => posted.push(data) });
  return { win: win as unknown as { localStorage: Storage; sessionStorage: Storage }, posted };
};

describe("웹 문서 막힌 창의 저장소 다리", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setStorageAccount("a");
  });
  afterEach(() => setStorageAccount(null));

  test("CSP가 맨 앞, 저장소 다리가 그 뒤, 문서가 그다음", () => {
    const out = lockDownHtml(withStorageBridge(APP, {}));
    expect(out.indexOf("Content-Security-Policy")).toBeLessThan(out.indexOf(WEB_DOC_STORE_MESSAGE));
    expect(out.indexOf(WEB_DOC_STORE_MESSAGE)).toBeLessThan(out.indexOf("<html>"));
    expect(out.startsWith("<!doctype html><meta")).toBe(true);
  });

  test("저장소가 막혀 있으면 메모리 저장소를 끼우고, 바뀐 내용을 부모 창에 보낸다", () => {
    const { win, posted } = runBridge(withStorageBridge(APP, { streak: "7" }));
    expect(win.localStorage.getItem("streak")).toBe("7");
    win.localStorage.setItem("read", "창세기 1장");
    expect(win.localStorage.getItem("read")).toBe("창세기 1장");
    expect((win.localStorage as unknown as Record<string, string>).read).toBe("창세기 1장");
    expect(win.localStorage.length).toBe(2);
    expect(posted[posted.length - 1]).toEqual({ type: WEB_DOC_STORE_MESSAGE, items: { streak: "7", read: "창세기 1장" } });
    win.sessionStorage.setItem("tab", "check");
    expect(win.sessionStorage.getItem("tab")).toBe("check");
    expect(posted).toHaveLength(1);
    win.localStorage.removeItem("streak");
    expect(Object.keys(win.localStorage)).toEqual(["read"]);
  });

  test("스크립트를 끊는 글자는 바꿔 넣는다", () => {
    const html = withStorageBridge(APP, { note: "</script><script>alert(1)</script>" });
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    const { win } = runBridge(html);
    expect(win.localStorage.getItem("note")).toBe("</script><script>alert(1)</script>");
  });

  test("부모 창은 글자 묶음만 한도 안에서 문서 이름별로 둔다", () => {
    expect(storeFromMessage({ type: WEB_DOC_STORE_MESSAGE, items: { a: "1" } })).toEqual({ a: "1" });
    expect(storeFromMessage({ type: "other", items: { a: "1" } })).toBeNull();
    expect(storeFromMessage({ type: WEB_DOC_STORE_MESSAGE, items: { a: 1 } })).toBeNull();
    expect(storeFromMessage({ type: WEB_DOC_STORE_MESSAGE, items: { a: "x".repeat(WEB_DOC_STORE_MAX) } })).toBeNull();
    const key = webDocStoreKey("성경 읽기 앱");
    saveWebDocStore(key, { read: "1" });
    expect(readWebDocStore(key)).toEqual({ read: "1" });
    expect(readWebDocStore(webDocStoreKey("다른 앱"))).toEqual({});
  });

  test("이름이 같은 앱이라도 다른 계정이 저장한 내용은 넣지 않는다", () => {
    const key = webDocStoreKey("독서 기록");
    saveWebDocStore(key, { note: "a의 글" });
    setStorageAccount("b");
    expect(readWebDocStore(key)).toEqual({});
    saveWebDocStore(key, {});
    setStorageAccount("a");
    expect(readWebDocStore(key)).toEqual({ note: "a의 글" });
  });

  describe("계정 없이 두던 옛 저장 내용", () => {
    const key = webDocStoreKey("독서 기록");
    beforeEach(() => window.localStorage.setItem(key, JSON.stringify({ note: "옛 글" })));

    test("이 브라우저에서 Alter를 쓴 계정이 나뿐이면 내 것으로 옮긴다", () => {
      writeActiveConversation("a", "s1", "c1");
      writeActiveConversation("a", "s2", "c2");
      expect(readWebDocStore(key)).toEqual({ note: "옛 글" });
      expect(window.localStorage.getItem(key)).toBeNull();
      expect(readWebDocStore(key)).toEqual({ note: "옛 글" });
      setStorageAccount("b");
      expect(readWebDocStore(key)).toEqual({});
    });

    test("누구 것인지 모르면 보이지 않게 하되 지우지 않는다", () => {
      expect(readWebDocStore(key)).toEqual({});
      writeActiveConversation("a", "s1", "c1");
      writeActiveConversation("b", "s1", "c2");
      expect(readWebDocStore(key)).toEqual({});
      expect(window.localStorage.getItem(key)).toBe(JSON.stringify({ note: "옛 글" }));
    });
  });
});
