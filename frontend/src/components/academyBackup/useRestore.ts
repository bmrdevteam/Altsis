import { useState } from "react";
import i18n from "i18n";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { backupKindName, TBackupKind } from "./backupKind";

/** 복구할 것: 올린 파일의 내용이거나, 서버에 있는 백업의 이름 */
type TSource = { documents: unknown[] } | { title: string };

/** 무엇이 바뀌는지 묻고 나서 복구한다. 그만두거나 실패하면 false. */
const useRestore = (academyId: string) => {
  const { AcademyAPI } = useAPIv2();
  const [restoring, setRestoring] = useState(false);

  const restore = async (kind: TBackupKind, source: TSource): Promise<boolean> => {
    const name = backupKindName(kind);
    const question =
      "title" in source
        ? i18n.t("admin:backup.confirmRestoreTitle", { name, title: source.title })
        : i18n.t("admin:backup.confirmRestore", { name, n: source.documents.length });
    if (!window.confirm(question)) return false;
    setRestoring(true);
    try {
      const { withoutPassword } = await AcademyAPI.URestoreAcademy({ params: { academyId }, data: { model: kind, ...source } });
      alert(withoutPassword ? `${SUCCESS_MESSAGE}\n\n${i18n.t("admin:backup.restoredNoPassword", { n: withoutPassword })}` : SUCCESS_MESSAGE);
      return true;
    } catch (err) {
      ALERT_ERROR(err);
      return false;
    } finally {
      setRestoring(false);
    }
  };

  return { restoring, restore };
};

export default useRestore;
