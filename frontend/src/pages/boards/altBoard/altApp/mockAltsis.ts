import type { AltsisRecord } from "./altsis-app";

/** 외부 에이전트가 브라우저에서 화면만 확인할 때 쓰는 메모리 저장소. */
export function installMockAltsis() {
  const tables = new Map<string, AltsisRecord[]>();
  const listeners = new Map<string, Set<(record: AltsisRecord) => void>>();
  const files = new Map<string, string>();

  const emit = (collection: string, event: string, record: AltsisRecord) => {
    listeners.get(`${collection}:${event}`)?.forEach((handler) => handler(record));
  };

  window.altsis = {
    auth: {
      getUser: async () => ({ _id: "local-user", userName: "미리보기" }),
    },
    from(collection: string) {
      return {
        select: async () => ({ records: tables.get(collection) || [] }),
        insert: async (data) => {
          const record = { _id: String(Date.now()), collection, owner: "local-user", data };
          tables.set(collection, [...(tables.get(collection) || []), record]);
          emit(collection, "insert", record);
          return { record };
        },
        update: async (id, data) => {
          const records = tables.get(collection) || [];
          const record = records.find((item) => item._id === id);
          if (!record) throw new Error("기록을 찾을 수 없습니다.");
          record.data = { ...record.data, ...data };
          emit(collection, "update", record);
          return { record };
        },
        delete: async (id) => {
          const records = tables.get(collection) || [];
          const record = records.find((item) => item._id === id);
          if (!record) throw new Error("기록을 찾을 수 없습니다.");
          tables.set(collection, records.filter((item) => item._id !== id));
          emit(collection, "delete", record);
          return { record };
        },
        on(event, handler) {
          const key = `${collection}:${event}`;
          const set = listeners.get(key) || new Set();
          set.add(handler);
          listeners.set(key, set);
          return () => set.delete(handler);
        },
      };
    },
    storage: {
      upload: async (file) => {
        const assetId = `file-${files.size + 1}`;
        files.set(assetId, URL.createObjectURL(file));
        return { assetId };
      },
      getUrl: async (fileId) => ({ url: files.get(fileId) || "" }),
      delete: async (fileId) => {
        files.delete(fileId);
        return { ok: true };
      },
    },
  };
}
