export type AltsisRecord = {
  _id: string;
  collection: string;
  owner: string | null;
  data: Record<string, unknown>;
};

export type AltsisQuery = {
  filters?: { field: string; op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains"; value: unknown }[];
  limit?: number;
  skip?: number;
  sort?: string;
  descending?: boolean;
};

export interface AltsisCollection {
  select(query?: AltsisQuery): Promise<{ records: AltsisRecord[] }>;
  insert(data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
  update(id: string, data: Record<string, unknown>): Promise<{ record: AltsisRecord }>;
  delete(id: string): Promise<{ record: AltsisRecord }>;
  on(event: "insert" | "update" | "delete", handler: (record: AltsisRecord) => void): () => void;
}

export interface AltsisSdk {
  auth: { getUser(): Promise<{ _id: string; userId?: string; userName?: string; role?: string }> };
  from(collection: string): AltsisCollection;
  storage: {
    upload(file: File, meta?: { purpose?: "asset" | "upload"; recordId?: string; fieldKey?: string }): Promise<{ assetId: string }>;
    getUrl(fileId: string): Promise<{ url: string; expiresAt?: string }>;
    delete(fileId: string): Promise<{ ok: boolean }>;
  };
}

declare global {
  interface Window {
    altsis: AltsisSdk;
  }
}

export {};
