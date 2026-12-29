import i18n from "i18n";
import { createContext, useContext } from "react";

/**
 * 초안 카드 한 장이 맡는 일. 대화(AlterPanel)가 이 답의 확인 상태를 보고 정해 카드에 내려 준다.
 * 예전에는 「반영·취소」 줄이 카드 밖에 따로 붙고 카드 안에도 넣기 단추가 있어 같은 일이 두 번 보였다.
 * 이제 넣기·버리기·고쳐 달라기·넣은 뒤 한 줄은 모두 카드 안에서만 보인다(시안 E).
 */
export type TDraftCardActions = {
  /** 카드의 한 가지 주된 일(예: 양식에 넣기). 없으면 초안 종류가 정한 넣기 단추를 쓴다. */
  primary?: { label: string; onClick: () => void; busy?: boolean; danger?: boolean };
  /** ⋯ 메뉴 「이 초안 버리기」 */
  discard?: () => void;
  /** ⋯ 메뉴 「고쳐 달라고 하기」 */
  revise?: () => void;
  /** 넣은 뒤 카드가 접히며 보일 한 줄과 되돌리기 */
  done?: { text: string; onUndo?: () => void };
};

export const DraftCardActionsContext = createContext<TDraftCardActions>({});

export const useDraftCardActions = () => useContext(DraftCardActionsContext);

/** 카드의 ⋯ 메뉴 이름. 대화 기록 줄(draftHistory)도 이 이름으로 Alter에게 알려 준다. */
export const DRAFT_CARD_LABEL = {
  full: "전체 내용 보기",
  copy: "내용 복사",
  pdf: "PDF로 받기",
  markdown: "마크다운으로 받기",
  source: "원본 보기",
  revise: "고쳐 달라고 하기",
  discard: "이 초안 버리기",
  undo: "되돌리기",
} as const;

/** 화면에 보이는 메뉴 이름(언어에 따라). */
export const draftCardLabel = (key: keyof typeof DRAFT_CARD_LABEL) => i18n.t(`alter:draftMenu.${key}`);
