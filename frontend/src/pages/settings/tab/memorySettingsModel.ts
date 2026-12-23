import i18n from "i18n";
import { TAlterMemory, TAlterMemoryKind } from "types/alterMemories";

export type MemoryKind = TAlterMemoryKind;

export type AlterMemory = TAlterMemory;

export const memoryKindLabel = (kind: string) => i18n.t(kind === "preference" ? "settings:memory.kind.preference" : "settings:memory.kind.context");

/** 기억이 어디서 왔는지(#878): 설정에서 직접 적었는지, 대화에서 확인 카드를 눌렀는지. */
export const memorySourceLabel = (source: string) =>
  i18n.t(source === "confirmed" ? "settings:memory.source.confirmed" : "settings:memory.source.user");

/** 자동으로 지워지는 날(#878). 날짜를 못 읽으면 빈 글. */
export const memoryExpiryLabel = (expiresAt?: string) => {
  const at = expiresAt ? new Date(expiresAt) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return i18n.t("settings:memory.keptUntil", { date: `${at.getFullYear()}.${pad(at.getMonth() + 1)}.${pad(at.getDate())}` });
};
