/**
 * 파일 칸이 파일을 올리고 여는 곳. 보통은 양식 첨부(/files/form)이고, 여는 권한이 다른 화면(수업 평가)은
 * FileCellStoreContext로 자기 길을 준다. 칸 안의 사진·크게 보기·미리 보기가 모두 이것을 쓴다.
 */
import { createContext, useContext } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TFileCellItem } from "../../functions/fileCell";

export type TFileCellStore = {
  upload: (file: File) => Promise<TFileCellItem>;
  /** view면 화면에서 바로 여는 주소, 아니면 내려받는 주소 */
  sign: (item: Pick<TFileCellItem, "key" | "originalName">, view: boolean) => Promise<string>;
};

export const FileCellStoreContext = createContext<TFileCellStore | null>(null);

const useFileCellStore = (): TFileCellStore => {
  const given = useContext(FileCellStoreContext);
  const { FileAPI } = useAPIv2();
  if (given) return given;
  return {
    upload: async (file) => {
      const data = new FormData();
      data.append("file", file);
      const { originalName, key, mimeType, size } = await FileAPI.CUploadFileForm({ data });
      return { originalName, key, mimeType, size };
    },
    sign: async (item, view) => {
      const { preSignedUrl } = await FileAPI.RSignedUrlDocument({
        query: { key: item.key, fileName: item.originalName, ...(view ? { view: true } : {}) },
      });
      return preSignedUrl;
    },
  };
};

export default useFileCellStore;
