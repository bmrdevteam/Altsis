export type MemoryKind = "preference" | "context";

export type AlterMemory = {
  _id: string;
  kind: MemoryKind;
  content: string;
  source: "user" | "confirmed";
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
};

export const memoryKindLabel = (kind: string) => (kind === "preference" ? "선호" : "맥락");

export const memorySourceLabel = (source: string) =>
  source === "confirmed" ? "대화에서 확인해 저장" : "직접 입력";
