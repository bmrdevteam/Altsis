import { ALERT_ERROR } from "hooks/useAPIv2";
import useSheetFileAPI from "hooks/useSheetFileAPI";
import { saveBlob } from "components/markdown/downloadDocument";
import { XLSX_TYPE, xlsxName } from "components/sheetBook/bookFile";
import i18n from "i18n";
import type { TPost } from "types/post";

/** 시트로 만든 글을 엑셀 파일로 내려받는다. 이름은 글 제목이다. */
const useSheetDownload = () => {
  const { RPostSource } = useSheetFileAPI();
  return async (post: Pick<TPost, "_id" | "title">) => {
    try {
      const bytes = await RPostSource(post._id);
      saveBlob(new Blob([bytes], { type: XLSX_TYPE }), xlsxName(post.title, i18n.t("editor:mode.sheet")));
    } catch (error) {
      ALERT_ERROR(error);
    }
  };
};

export default useSheetDownload;
