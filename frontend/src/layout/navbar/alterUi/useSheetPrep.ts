import { useRef, useState } from "react";
import type { TAlterPageContext } from "contexts/alterContext";

export type TSheetPlace = "here" | "new";
/** 설정 기록에 저장되는 값(서버 services/alterSetup.js가 허용하는 글). 화면에는 plainSetupWord로 그린다. */
const PLACE_VALUE: Record<TSheetPlace, string> = { here: "지금 시트", new: "새 시트" };

/** 시트 초안의 설정. 요청에 실을 값과 설정 카드에 남길 글을 함께 준다. */
const useSheetPrep = () => {
  const [place, setPlace] = useState<TSheetPlace>("here");
  const sending = useRef(place);
  sending.current = place;
  return {
    place,
    setPlace,
    /** 보낼 때의 값. stayHere로 바꾼 것이 다시 그리기 전에도 보인다. */
    get said() {
      return PLACE_VALUE[sending.current];
    },
    get parts() {
      return [PLACE_VALUE[sending.current]];
    },
    /** 결과를 이어 고칠 때는 방금 만든 시트를 고친다. */
    stayHere: () => {
      sending.current = "here";
      setPlace("here");
    },
    /** 요청에 싣는 화면 문맥 */
    context: (page: TAlterPageContext | null) => ({
      pageType: "spreadsheet",
      sheetOpen: !!page?.applySheetDraft,
      label: page?.label || "",
      boardId: page?.boardId || "",
      boardName: page?.boardName || "",
      sheetPlace: sending.current,
      sheetView: page?.getSheetView?.() ?? null,
    }),
  };
};

export type TSheetPrep = ReturnType<typeof useSheetPrep>;
export default useSheetPrep;
