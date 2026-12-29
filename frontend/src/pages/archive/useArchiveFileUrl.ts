import useAPIv2 from "hooks/useAPIv2";
import { TArchiveFile } from "./useArchiveUpload";

/**
 * 기록 파일을 여는 주소. 저장된 파일은 서버가 권한을 보고 새로 준다. 방금 올려 아직 저장하지 않은 파일은
 * 기록에 없어 서버가 주지 않으므로, 올릴 때 받은 주소로 연다.
 */
export default function useArchiveFileUrl(label: string) {
  const { FileAPI } = useAPIv2();

  return async (file: TArchiveFile, archive: string | undefined, fieldLabel: string, view: boolean): Promise<string> => {
    try {
      if (!archive) throw new Error("not saved yet");
      const { preSignedUrl } = await FileAPI.RSignedUrlArchive({
        query: { key: file.key, archive, label, fieldLabel, fileName: file.originalName, ...(view ? { view } : {}) },
      });
      return preSignedUrl;
    } catch (err) {
      if (file.preSignedUrl) return file.preSignedUrl;
      throw err;
    }
  };
}
