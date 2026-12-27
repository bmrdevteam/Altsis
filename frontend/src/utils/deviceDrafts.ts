/**
 * 저장하지 못한 파일 내용을 이 기기에 잠시 둔다(IndexedDB). 자료의 파일과 보드 문서의 시트·발표·홈페이지가 함께 쓴다.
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

/** 기한이 지난 것을 치우고, 이 자리의 것을 준다. */
export const readDraft = async <T extends TDeviceDraft>(userId: string, itemId: string): Promise<T | undefined> => {
  const [keys, drafts] = [
    (await quietly(withStore("readonly", (store) => store.getAllKeys()))) ?? [],
    ((await quietly(withStore("readonly", (store) => store.getAll()))) ?? []) as T[],
  ];
  const old = keys.filter((_key, i) => drafts[i] && isOld(drafts[i]));
  await Promise.all(old.map((key) => quietly(withStore("readwrite", (store) => store.delete(key)))));
  const at = keys.indexOf(keyOf(userId, itemId));
  return at >= 0 && !old.includes(keys[at]) ? drafts[at] : undefined;
};
