import type { AltsisEvent, AltsisQuery, AltsisRecord } from "./altsis-app";

/** 외부 에이전트가 브라우저에서 화면만 확인할 때 쓰는 메모리 저장소. */
export function installMockAltsis() {
  const tables = new Map<string, AltsisRecord[]>();
  const listeners = new Map<string, Set<(record: AltsisRecord) => void>>();
  const files = new Map<string, string>();

  const emit = (collection: string, event: string, record: AltsisRecord) => {
    listeners.get(`${collection}:${event}`)?.forEach((handler) => handler(record));
  };

  const from = (collection: string) => ({
    select: async (_query?: AltsisQuery) => ({ records: tables.get(collection) || [] }),
    insert: async (data: Record<string, unknown>) => {
      const record = { _id: String(Date.now()), collection, owner: "local-user", data };
      tables.set(collection, [...(tables.get(collection) || []), record]);
      emit(collection, "insert", record);
      return { record };
    },
    update: async (id: string, data: Record<string, unknown>) => {
      const records = tables.get(collection) || [];
      const record = records.find((item) => item._id === id);
      if (!record) throw new Error("기록을 찾을 수 없습니다.");
      record.data = { ...record.data, ...data };
      emit(collection, "update", record);
      return { record };
    },
    delete: async (id: string) => {
      const records = tables.get(collection) || [];
      const record = records.find((item) => item._id === id);
      if (!record) throw new Error("기록을 찾을 수 없습니다.");
      tables.set(collection, records.filter((item) => item._id !== id));
      emit(collection, "delete", record);
      return { record };
    },
    on(event: AltsisEvent, handler: (record: AltsisRecord) => void) {
      const key = `${collection}:${event}`;
      const set = listeners.get(key) || new Set();
      set.add(handler);
      listeners.set(key, set);
      return () => set.delete(handler);
    },
  });

  window.altsis = {
    auth: {
      getUser: async () => ({ _id: "local-user", userName: "미리보기" }),
    },
    context: async () => ({
      user: { name: "미리보기", role: "선생님" },
      app: { title: "미리보기" },
      board: { name: "보드" },
    }),
    members: async () => ({ members: [{ name: "미리보기", role: "선생님" }] }),
    ai: {
      ask: async () => ({ text: "미리보기 답변입니다." }),
    },
    from,
    data: {
      select: (collection: string, query?: AltsisQuery) => from(collection).select(query),
      insert: (collection: string, data: Record<string, unknown>) => from(collection).insert(data),
      update: (collection: string, id: string, data: Record<string, unknown>) => from(collection).update(id, data),
      delete: (collection: string, id: string) => from(collection).delete(id),
      subscribe: (collection: string, event: AltsisEvent, handler: (record: AltsisRecord) => void) => (
        from(collection).on(event, handler)
      ),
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
    camera: { capture: async () => ({ fileId: "file-preview" }) },
    geo: { current: async () => ({ latitude: 37.5665, longitude: 126.978 }) },
    api: { fetch: async (provider: "weather" | "air" | "holidays") => ({ provider, preview: true }) },
    notify: async () => ({ sent: 0, preview: true }),
    remind: async () => ({ ok: true, preview: true }),
    push: { subscribe: async () => ({ ok: false, preview: true }) },
  };
}
