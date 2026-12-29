/** 파일로 복구하기: 내려받아 둔 백업 파일을 고른다. 파일 이름에서 종류를 알아보면 그 종류로 맞춘다. */
import { ChangeEvent, useRef, useState } from "react";
import i18n from "i18n";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Select from "components/select/Select";
import Textarea from "components/textarea/Textarea";
import { BACKUP_MODELS } from "utils/backupModels";
import { kindOfFileName, TBackupKind } from "./backupKind";
import useRestore from "./useRestore";
import Working from "./Working";

/** 미리 보기에 다 펼치는 문서 수 */
const PREVIEW_ALL = 10000;
const preview = (documents: unknown[]) =>
  documents.length <= PREVIEW_ALL ? JSON.stringify(documents, null, "\t") : `${JSON.stringify(documents[0], null, "\t")}.....`;

const readDocuments = (text: string): unknown[] | null => {
  try {
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
};

const RestorePopup = ({ academyId, onClose }: { academyId: string; onClose: () => void }) => {
  const { restoring, restore } = useRestore(academyId);
  const [kind, setKind] = useState<TBackupKind>(BACKUP_MODELS[0]);
  const [file, setFile] = useState<{ name: string; documents: unknown[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    if (chosen.type !== "application/json") return alert(i18n.t("admin:backup.needJson"));
    const documents = readDocuments(await chosen.text());
    if (input.current) input.current.value = "";
    if (!documents) return alert(i18n.t("admin:backup.needArray"));
    setFile({ name: chosen.name, documents });
    setKind(kindOfFileName(chosen.name) ?? kind);
  };

  const start = async () => {
    if (!file) return alert(i18n.t("admin:backup.needFile"));
    if (await restore(kind, { documents: file.documents })) onClose();
  };

  return (
    <Popup
      setState={onClose}
      style={{ borderRadius: "8px", maxWidth: "480px", maxHeight: "600px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:backup.restoreTitle")}
      contentScroll
      footer={
        <Button disabled={restoring} type="ghost" onClick={start}>
          {i18n.t("admin:backup.restore")}
        </Button>
      }
    >
      <div style={{ marginTop: "24px" }}>
        {restoring ? (
          <Working text={i18n.t("admin:backup.restoring")} />
        ) : (
          <>
            <Select
              appearence="flat"
              label={i18n.t("admin:backup.chooseModel")}
              required
              onChange={setKind}
              selectedValue={kind}
              options={BACKUP_MODELS.map((value) => ({ text: i18n.t(`admin:backup.option.${value}`), value }))}
            />
            <div style={{ display: "flex", gap: "24px", marginTop: "24px", alignItems: "center" }}>
              <Button type="ghost" style={{ height: "32px", width: "120px" }} onClick={() => input.current?.click()}>
                {file ? i18n.t("admin:users.bulk.changeFile") : i18n.t("admin:users.bulk.chooseFile")}
              </Button>
              <span style={{ color: "gray" }}>{file ? `${file.name} (${file.documents.length})` : i18n.t("admin:users.bulk.noFile")}</span>
              <input type="file" ref={input} aria-label={i18n.t("admin:users.bulk.chooseFile")} style={{ display: "none" }} onChange={choose} />
            </div>
            {file && <Textarea key={file.name} disabled defaultValue={preview(file.documents)} rows={15} style={{ marginTop: "12px" }} />}
          </>
        )}
      </div>
    </Popup>
  );
};

export default RestorePopup;
