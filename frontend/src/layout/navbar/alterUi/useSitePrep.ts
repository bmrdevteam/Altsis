import type { TAlterPageContext } from "contexts/alterContext";
import useLookPrep from "./useLookPrep";

/** 홈페이지 초안의 설정. 요청에 실을 값과 설정 카드에 남길 글을 함께 준다. */
const useSitePrep = () => {
  const look = useLookPrep();
  return {
    look,
    get parts() {
      return [look.said];
    },
    /** 요청에 싣는 화면 문맥 */
    context: (page: TAlterPageContext | null) => {
      const screen = page?.getSiteView?.();
      return {
        pageType: "site",
        siteOpen: !!page?.applySiteDraft,
        label: page?.label || "",
        boardId: page?.boardId || "",
        boardName: page?.boardName || "",
        siteLook: look.sent,
        siteView: screen?.view ?? null,
        siteForeign: screen?.foreign ?? false,
      };
    },
  };
};

export default useSitePrep;
