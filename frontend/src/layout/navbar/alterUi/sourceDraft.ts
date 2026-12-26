import i18n from "i18n";
import type { TAlterPageContext, TAlterSkillId } from "contexts/alterContext";
import type { TDraftPlaced } from "components/deck/deckBundle";
import type { TSheetPlaced } from "components/sheetBook/sheetDraft";
import { notice, TLocalNotice } from "./localNotice";
import { isDeckDraft, isSheetDraft, TAlterDeckDraftResult, TAlterDraftResult, TAlterSheetDraftResult } from "./types";

/** 열린 발표·시트에 바로 넣는 초안. 저장 전이고 되돌리기 한 번이면 없던 일이 된다. */
type TSourceDraft = TAlterDeckDraftResult | TAlterSheetDraftResult;
export type TSourceSkill = "deck-draft" | "sheet-draft";
/** 넣은 뒤 카드에 보일 것. undo는 그 뒤로 고쳤으면 false */
export type TDraftDone = { count: number; skipped: number; undo?: () => unknown; /** 넣은 결과 한 줄 */ text?: string };

export const isSourceSkill = (skill: TAlterSkillId): skill is TSourceSkill => skill === "deck-draft" || skill === "sheet-draft";
export const isSourceDraft = (draft?: TAlterDraftResult | null): draft is TSourceDraft => isDeckDraft(draft) || isSheetDraft(draft);

/** 이 화면에서 넣는 길. 그 화면이 아니면 없다. */
export const sourcePut = (page: TAlterPageContext | null, skill: TSourceSkill) => (skill === "deck-draft" ? page?.applyDeckDraft : page?.applySheetDraft);
export const skillOfSource = (draft: TSourceDraft): TSourceSkill => (isDeckDraft(draft) ? "deck-draft" : "sheet-draft");

const joined = (parts: string[]) => parts.filter(Boolean).join(" · ");

const deckText = ({ count, plain, changed, skipped, tight = [] }: TDraftPlaced) =>
  joined([
    changed ? i18n.t(changed === 1 ? "alter:apply.deckEditedOne" : "alter:apply.deckEditedMany", { n: changed }) : i18n.t(count === 1 ? "alter:apply.deckDoneOne" : "alter:apply.deckDoneMany", { n: count }),
    skipped ? i18n.t("alter:apply.deckSkipped", { n: skipped }) : "",
    tight.length ? i18n.t("alter:apply.deckTight", { list: tight.join(", ") }) : "",
    plain ? i18n.t("alter:apply.deckPlain", { n: plain }) : "",
  ]);

const sheetText = ({ count, changed, kept, errors }: TSheetPlaced) =>
  joined([
    count ? i18n.t(count === 1 ? "alter:apply.sheetDoneOne" : "alter:apply.sheetDoneMany", { n: count }) : i18n.t("alter:apply.sheetPut"),
    changed ? i18n.t(changed === 1 ? "alter:apply.sheetChangedOne" : "alter:apply.sheetChangedMany", { n: changed }) : "",
    kept ? i18n.t("alter:apply.sheetKept") : "",
    errors.length ? i18n.t("alter:apply.sheetErrors", { list: errors.join(", ") }) : "",
  ]);

/** 초안을 넣는다. 넣지 못했으면 알릴 말 */
export const putSourceDraft = async (page: TAlterPageContext | null, draft: TSourceDraft): Promise<TDraftDone | TLocalNotice> => {
  try {
    if (isDeckDraft(draft)) {
      if (!page?.applyDeckDraft) return notice("noPlaceHere");
      const placed = await page.applyDeckDraft(draft);
      return placed ? { count: placed.count, skipped: placed.plain, undo: placed.undo, text: deckText(placed) } : notice(draft.edits ? "deckNotEdited" : "deckNotPut");
    }
    if (!page?.applySheetDraft) return notice("noPlaceHere");
    const placed = await page.applySheetDraft(draft);
    return placed ? { count: placed.count, skipped: placed.kept, undo: placed.undo, text: sheetText(placed) } : notice("sheetNotPut");
  } catch (error) {
    console.error(error);
    return notice(isDeckDraft(draft) ? "deckNotPut" : "sheetNotPut");
  }
};
