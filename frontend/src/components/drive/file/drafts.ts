/**
 * 저장하지 못한 채 닫힌 내용을 이 기기에 잠시 둔다(IndexedDB). 다음에 같은 사람이 같은 파일을 고치려 할 때만 이어서 쓸지 묻는다.
 * 저장이 막힌 브라우저에서는 조용히 하지 않는다. 화면은 그대로 쓸 수 있다.
 */
export type TDraft = {
  bytes: ArrayBuffer;
  /** 무엇 위에 고친 것인지 */
  version: string;
  savedAt: number;
  /** 이 내용에서 이미 빠진 것(lostParts의 「종류:개수」) */
  lost: string[];
};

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
    console.warn("DRIVE_DRAFT", error);
    return undefined;
  });

const keyOf = (userId: string, itemId: string) => `${userId}:${itemId}`;
const isOld = ({ savedAt }: TDraft) => Date.now() - savedAt > KEEP_MS;

export const dropDraft = (userId: string, itemId: string) => quietly(withStore("readwrite", (store) => store.delete(keyOf(userId, itemId))));

export const storeDraft = (userId: string, itemId: string, draft: Omit<TDraft, "savedAt">) =>
  quietly(withStore("readwrite", (store) => store.put({ ...draft, savedAt: Date.now() }, keyOf(userId, itemId))));

/** 기한이 지난 것을 누구 것이든 치우고, 이 파일의 것을 준다. */
export const readDraft = async (userId: string, itemId: string): Promise<TDraft | undefined> => {
  const [keys, drafts] = [
    (await quietly(withStore("readonly", (store) => store.getAllKeys()))) ?? [],
    ((await quietly(withStore("readonly", (store) => store.getAll()))) ?? []) as TDraft[],
  ];
  const old = keys.filter((_key, i) => drafts[i] && isOld(drafts[i]));
  await Promise.all(old.map((key) => quietly(withStore("readwrite", (store) => store.delete(key)))));
  const at = keys.indexOf(keyOf(userId, itemId));
  return at >= 0 && !old.includes(keys[at]) ? drafts[at] : undefined;
};
