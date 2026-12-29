/**
 * 저장하지 못한 파일 내용을 이 기기에 잠시 둔다(IndexedDB). 자료의 파일, 보드 문서의 시트·발표·홈페이지, 활동 양식의 에디터 칸이 함께 쓴다.
 * 같은 사람이 같은 것을 다시 고치려 할 때만 이어서 쓸지 묻는다. 기한이 지나면 누구 것이든 치운다.
 * 저장이 막힌 브라우저에서는 조용히 하지 않는다. 화면은 그대로 쓸 수 있다.
 */
export type TDeviceDraft = { bytes: ArrayBuffer; savedAt: number };

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const STORE = "drafts";

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("altsisDrive", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
};

const quietly = <T>(work: Promise<T>): Promise<T | undefined> =>
  work.catch((error) => {
    console.warn("DEVICE_DRAFT", error);
    return undefined;
  });

const keyOf = (userId: string, itemId: string) => `${userId}:${itemId}`;
const isOld = ({ savedAt }: TDeviceDraft) => Date.now() - savedAt > KEEP_MS;

export const dropDraft = (userId: string, itemId: string) => quietly(withStore("readwrite", (store) => store.delete(keyOf(userId, itemId))));

export const storeDraft = <T extends TDeviceDraft>(userId: string, itemId: string, draft: Omit<T, "savedAt">) =>
  quietly(withStore("readwrite", (store) => store.put({ ...draft, savedAt: Date.now() }, keyOf(userId, itemId))));

/** prefix로 시작하는 자리의 것을 모두 지운다 */
export const dropDrafts = (userId: string, prefix: string) => {
  if (typeof indexedDB === "undefined") return Promise.resolve(undefined);
  const from = keyOf(userId, prefix);
  return quietly(withStore("readwrite", (store) => store.delete(IDBKeyRange.bound(from, `${from}\uffff`))));
};

/** 기한이 지난 것을 누구 것이든 치운다. 내용이 클 수 있어 하나씩 넘긴다. */
const sweep = () =>
  quietly(
    withStore("readwrite", (store) => {
      const request = store.openCursor();
      request.addEventListener("success", () => {
        const cursor = request.result;
        if (!cursor) return;
        if (isOld(cursor.value as TDeviceDraft)) cursor.delete();
        cursor.continue();
      });
      return request;
    })
  );
let swept = false;

/** 이 자리의 것. 기한이 지났으면 없는 것이다. */
export const readDraft = async <T extends TDeviceDraft>(userId: string, itemId: string): Promise<T | undefined> => {
  if (!swept) {
    swept = true;
    await sweep();
  }
  const draft = (await quietly(withStore("readonly", (store) => store.get(keyOf(userId, itemId))))) as T | undefined;
  return draft && !isOld(draft) ? draft : undefined;
};
