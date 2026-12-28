import { ALERT_ERROR } from "hooks/useAPIv2";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import { isSourceMode, TSourceMode } from "components/editorModes/editorModes";
import { SOURCES } from "components/editorModes/sources";
import type { TPost } from "types/post";
import { saveBlob } from "utils/saveBlob";

type TLabel = "downloadMd" | "downloadXlsx" | "downloadPptx" | "downloadHwp" | "downloadHtml";
const LABELS: Record<TSourceMode, TLabel> = { sheet: "downloadXlsx", slides: "downloadPptx", hwp: "downloadHwp", site: "downloadHtml" };

/** 내려받기 단추의 이름 열쇠. 글이 원본이면 downloadMd */
export const downloadLabel = (mode?: string): TLabel => (isSourceMode(mode) ? LABELS[mode] : "downloadMd");

/** 파일이 원본인 글을 그 파일로 내려받는다. 이름은 글 제목이다. */
const useSourceDownload = () => {
  const { RPostSource } = useSourceFileAPI();
  return async (post: Pick<TPost, "_id" | "title" | "docSource">) => {
    const mode = post.docSource?.mode;
    if (!isSourceMode(mode)) return;
    try {
      const bytes = await RPostSource(post._id);
      saveBlob(new Blob([bytes], { type: SOURCES[mode].type }), SOURCES[mode].fileName(post.title, new Uint8Array(bytes)));
    } catch (error) {
      ALERT_ERROR(error);
    }
  };
};

export default useSourceDownload;
