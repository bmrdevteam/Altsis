import type { TDeckDraft, TDeckView, TDraftPlaced } from "components/deck/deckBundle";
import type { TSheetDraft, TSheetPlaced } from "components/sheetBook/sheetDraft";
import type { TSheetView } from "components/sheetBook/readSheet";
import type { TSiteDraft, TSitePlaced } from "components/samples/siteDraft";
import type { TSiteScreen } from "components/sitePage/readSite";

/** 발표·시트·홈페이지를 고치는 화면이 Alter에 여는 길 */
export type TAlterSourcePage = {
  /** 발표 초안이 읽을 지금 발표. 비어 있으면 null */
  getDeckView?: () => TDeckView | null;
  /** 열린 발표에 초안을 넣는다. 발표가 아직 열리지 않았으면 null */
  applyDeckDraft?: (draft: TDeckDraft & { title: string }) => Promise<TDraftPlaced | null>;
  /** 열린 시트에 초안을 넣는다. 시트가 아직 열리지 않았으면 null */
  applySheetDraft?: (draft: TSheetDraft) => Promise<TSheetPlaced | null>;
  /** 시트 초안이 읽을 지금 시트 */
  getSheetView?: () => TSheetView | null;
  /** 열린 홈페이지에 초안을 넣는다. 홈페이지를 고칠 수 없는 화면이면 null */
  applySiteDraft?: (draft: TSiteDraft) => Promise<TSitePlaced | null>;
  /** 홈페이지 초안이 읽을 지금 홈페이지 */
  getSiteView?: () => TSiteScreen | null;
};
