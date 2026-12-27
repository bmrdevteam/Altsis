import type { TAlterSkillId } from "./alterContext";
import type { TDressedDeck } from "components/samples/deckDraft";
import type { TDeckView, TDraftPlaced } from "components/deck/deckBundle";
import type { TSheetDraft, TSheetPlaced } from "components/sheetBook/sheetDraft";
import type { TSheetView } from "components/sheetBook/readSheet";
import type { TSiteDraft, TSitePlaced } from "components/samples/siteDraft";
import type { TSiteScreen } from "components/sitePage/readSite";

/** 발표·시트·홈페이지를 고치는 화면이 Alter에 여는 길 */
export type TAlterSourcePage = {
  /** 발표 초안이 읽을 지금 발표. 비어 있으면 null */
  getDeckView?: () => TDeckView | null;
  /** 열린 발표에 초안을 넣는다. 발표가 아직 열리지 않았으면 null */
  applyDeckDraft?: (draft: TDressedDeck & { title: string }) => Promise<TDraftPlaced | null>;
  /** 이 길이 화면 안의 칸(활동 양식의 칸)일 때 그 칸. 초안은 이 칸에 들어간다. */
  openSource?: { label: string; skill: TAlterSkillId; /** 사용자가 이 칸을 쓰는 중 */ focused: boolean };
  /** 열린 시트에 초안을 넣는다. 시트가 아직 열리지 않았으면 null */
  applySheetDraft?: (draft: TSheetDraft) => Promise<TSheetPlaced | null>;
  /** 시트 초안이 읽을 지금 시트 */
  getSheetView?: () => TSheetView | null;
  /** 열린 홈페이지에 초안을 넣는다. 홈페이지를 고칠 수 없는 화면이면 null */
  applySiteDraft?: (draft: TSiteDraft) => Promise<TSitePlaced | null>;
  /** 홈페이지 초안이 읽을 지금 홈페이지 */
  getSiteView?: () => TSiteScreen | null;
  /** 아직 저장하지 않은 새 글에 든 것의 이름. 다른 초안을 새 글로 옮기면 그 글에 저장되지 않아, 먼저 저장하게 한다. 없으면 "" */
  unsavedSource?: () => Promise<string>;
};
