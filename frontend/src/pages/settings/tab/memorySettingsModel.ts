import { TAlterMemory, TAlterMemoryKind } from "types/alterMemories";

export type MemoryKind = TAlterMemoryKind;

export type AlterMemory = TAlterMemory;

export const memoryKindLabel = (kind: string) => (kind === "preference" ? "선호" : "맥락");

export const memorySourceLabel = (source: string) =>
  source === "confirmed" ? "대화에서 확인해 저장" : "직접 입력";
