import { TAlterMemory, TAlterMemoryKind } from "types/alterMemories";

export type MemoryKind = TAlterMemoryKind;

export type AlterMemory = TAlterMemory;

export const memoryKindLabel = (kind: string) => (kind === "preference" ? "선호" : "맥락");

/** 기억이 어디서 왔는지(#878): 설정에서 직접 적었는지, 대화에서 확인 카드를 눌렀는지. */
export const memorySourceLabel = (source: string) =>
  source === "confirmed" ? "대화에서 확인" : "내가 저장";

/** 자동으로 지워지는 날(#878). 날짜를 못 읽으면 빈 글. */
export const memoryExpiryLabel = (expiresAt?: string) => {
  const at = expiresAt ? new Date(expiresAt) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}.${pad(at.getMonth() + 1)}.${pad(at.getDate())}까지 보관`;
};
