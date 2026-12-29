import i18n from "i18n";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

/** 기록에 넣은 파일. 주소(preSignedUrl)는 잠깐만 쓸 수 있고, 저장된 파일은 열 때마다 새로 받는다. */
export type TArchiveFile = {
  key: string;
  originalName: string;
  url?: string;
  preSignedUrl?: string;
  expiryDate?: string;
};

const IMAGE = /(jpeg|jpg|webp|png)$/;
const FILE = /(pdf|hwp|octet-stream|zip|sheet|document|pptx|jpeg|jpg|webp|png)$/;
const MAX_BYTES = 5 * 1024 * 1024;

/** 기록 화면 네 곳이 함께 쓰는 파일 올리기. 형식이나 크기가 맞지 않거나 올리지 못하면 알리고 undefined */
export default function useArchiveUpload() {
  const { FileAPI } = useAPIv2();

  return async (file: File | undefined, image: boolean): Promise<TArchiveFile | undefined> => {
    if (!file) return undefined;
    if (!(image ? IMAGE : FILE).test(file.type)) {
      alert(i18n.t("pages:archive.badFileType"));
      return undefined;
    }
    if (file.size > MAX_BYTES) {
      alert(i18n.t("pages:archive.fileTooBig"));
      return undefined;
    }
    const data = new FormData();
    data.append("file", file);
    try {
      return await FileAPI.CUploadFileArchive({ data });
    } catch (err) {
      ALERT_ERROR(err);
      return undefined;
    }
  };
}

/** 파일 고르기 창의 accept */
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
