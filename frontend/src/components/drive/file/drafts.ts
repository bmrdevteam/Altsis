/** 저장하지 못한 채 닫힌 파일의 임시 저장. 두는 곳은 utils/deviceDrafts.ts다. */
import { dropDraft, readDraft as read, storeDraft as store, TDeviceDraft } from "utils/deviceDrafts";

export type TDraft = TDeviceDraft & {
  /** 무엇 위에 고친 것인지 */
  version: string;
  /** 이 내용에서 이미 빠진 것(lostParts의 「종류:개수」) */
  lost: string[];
};

export { dropDraft };
export const storeDraft = (userId: string, itemId: string, draft: Omit<TDraft, "savedAt">) => store<TDraft>(userId, itemId, draft);
export const readDraft = (userId: string, itemId: string) => read<TDraft>(userId, itemId);
