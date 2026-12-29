import i18n from "i18n";
import type { TAlterPageContext, TAlterSkillId } from "contexts/alterContext";
import type { TDraftPlaced } from "components/deck/deckBundle";
import type { TSitePlaced } from "components/samples/siteDraft";
import type { TSheetPlaced } from "components/sheetBook/sheetDraft";
import { notice, TLocalNotice } from "./localNotice";
import { isDeckDraft, isSheetDraft, isSiteDraft, TAlterDeckDraftResult, TAlterDraftResult, TAlterSheetDraftResult, TAlterSiteDraftResult } from "./types";

/** 열린 발표·시트·홈페이지에 바로 넣는 초안. 저장 전이고 되돌리기 한 번이면 없던 일이 된다. */
type TSourceDraft = TAlterDeckDraftResult | TAlterSheetDraftResult | TAlterSiteDraftResult;
const PUT = { "deck-draft": "applyDeckDraft", "sheet-draft": "applySheetDraft", "site-draft": "applySiteDraft" } as const;
export type TSourceSkill = keyof typeof PUT;
/** 넣은 뒤 카드에 보일 것. undo는 그 뒤로 고쳤으면 false */
export type TDraftDone = { count: number; skipped: number; undo?: () => unknown; /** 넣은 결과 한 줄 */ text?: string };

export const isSourceSkill = (skill: TAlterSkillId): skill is TSourceSkill => Object.hasOwn(PUT, skill);
export const isSourceDraft = (draft?: TAlterDraftResult | null): draft is TSourceDraft => isDeckDraft(draft) || isSheetDraft(draft) || isSiteDraft(draft);

/** 이 화면에서 넣는 길. 그 화면이 아니면 없다. */
export const sourcePut = (page: TAlterPageContext | null, skill: TSourceSkill) => page?.[PUT[skill]];
/** 이 화면에 열린 것을 고치는 스킬. 발표·시트·홈페이지 화면이 아니면 없다. */
export const skillOfPage = (page: TAlterPageContext | null) => (Object.keys(PUT) as TSourceSkill[]).find((skill) => sourcePut(page, skill));
export const skillOfSource = (draft: TSourceDraft): TSourceSkill => (isDeckDraft(draft) ? "deck-draft" : isSiteDraft(draft) ? "site-draft" : "sheet-draft");

const joined = (parts: string[]) => parts.filter(Boolean).join(" · ");

const deckText = ({ count, plain, changed, skipped, restyled, tight = [] }: TDraftPlaced) =>
  joined([
    restyled ? i18n.t("alter:apply.restyled") : "",
    changed ? i18n.t(changed === 1 ? "alter:apply.deckEditedOne" : "alter:apply.deckEditedMany", { n: changed }) : restyled ? "" : i18n.t(count === 1 ? "alter:apply.deckDoneOne" : "alter:apply.deckDoneMany", { n: count }),
    skipped ? i18n.t("alter:apply.deckSkipped", { n: skipped }) : "",
    tight.length ? i18n.t("alter:apply.deckTight", { list: tight.join(", ") }) : "",
    plain ? i18n.t("alter:apply.deckPlain", { n: plain }) : "",
  ]);

const sheetText = ({ count, changed, kept, errors, restyled }: TSheetPlaced) =>
  joined([
    count ? i18n.t(count === 1 ? "alter:apply.sheetDoneOne" : "alter:apply.sheetDoneMany", { n: count }) : i18n.t(restyled ? "alter:apply.restyled" : "alter:apply.sheetPut"),
    changed ? i18n.t(changed === 1 ? "alter:apply.sheetChangedOne" : "alter:apply.sheetChangedMany", { n: changed }) : "",
    kept ? i18n.t("alter:apply.sheetKept") : "",
    errors.length ? i18n.t("alter:apply.sheetErrors", { list: errors.join(", ") }) : "",
  ]);

const siteText = ({ missed }: TSitePlaced) => joined([i18n.t("alter:apply.sitePut"), missed ? i18n.t("alter:apply.siteMissed", { n: missed }) : ""]);

/** 창을 연 뒤에 앱이 새로 배포되면 아직 받지 않은 화면 조각이 서버에 없다(2026-12-27 시험 서버). 새로고침해야 넣을 수 있다. */
const isStaleApp = (error: unknown) => (error as Error | null)?.name === "ChunkLoadError";

/** 초안을 넣는다. 넣지 못했으면 알릴 말 */
export const putSourceDraft = async (page: TAlterPageContext | null, draft: TSourceDraft): Promise<TDraftDone | TLocalNotice> => {
  try {
    if (isDeckDraft(draft)) {
      if (!page?.applyDeckDraft) return notice("noPlaceHere");
      const placed = await page.applyDeckDraft(draft);
      return placed ? { count: placed.count, skipped: placed.plain, undo: placed.undo, text: deckText(placed) } : notice(draft.edits ? "deckNotEdited" : "deckNotPut");
    }
    if (isSiteDraft(draft)) {
      if (!page?.applySiteDraft) return notice("noPlaceHere");
      const placed = await page.applySiteDraft(draft);
      return placed ? { count: placed.count, skipped: placed.missed, undo: placed.undo, text: siteText(placed) } : notice("siteNotPut");
    }
    if (!page?.applySheetDraft) return notice("noPlaceHere");
    const placed = await page.applySheetDraft(draft);
    return placed ? { count: placed.count, skipped: placed.kept, undo: placed.undo, text: sheetText(placed) } : notice("sheetNotPut");
  } catch (error) {
    console.error(error);
    if (isStaleApp(error)) return notice("staleApp");
    return notice(isDeckDraft(draft) ? "deckNotPut" : isSiteDraft(draft) ? "siteNotPut" : "sheetNotPut");
  }
};
