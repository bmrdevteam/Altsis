/** 저장하려는데 다른 사람이 먼저 저장했을 때 뜨는 창. 덮어쓸지, 고치던 것을 사본으로 남길지 고른다. */
import i18n from "i18n";
import { sameScreenDay, screenClock, screenDayKey } from "i18n/schoolTime";
import { useEffect } from "react";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "../editor.module.scss";
import { useEditorSource } from "../editorSource";
import useEditorStore from "../store/useEditorStore";

const whenOf = (savedAt: string) => (sameScreenDay(savedAt, Date.now()) ? screenClock(savedAt) : `${screenDayKey(savedAt)} ${screenClock(savedAt)}`);

const SaveConflictPopup = () => {
  const navigate = useAppNavigate();
  const { FormAPI } = useEditorSource();
  const conflict = useEditorStore((s) => s.saveConflict);
  const isSaving = useEditorStore((s) => s.isSaving);
  const { clearSaveConflict, overwriteSaved, saveAsCopy, setModalOpen } = useEditorStore.getState();
  const isOpen = conflict !== null;

  useEffect(() => {
    if (!isOpen) return;
    setModalOpen(true);
    return () => setModalOpen(false);
  }, [isOpen, setModalOpen]);

  if (!conflict) return null;

  const copy = async () => {
    const copyId = await saveAsCopy(FormAPI);
    if (copyId) navigate(`/admin/forms/${copyId}`);
  };
  const { userName, savedAt } = conflict;

  return (
    <Popup
      setState={clearSaveConflict}
      title={userName ? i18n.t("editor:conflict.title", { name: userName }) : i18n.t("editor:conflict.titleUnknown")}
      style={{ width: "400px", maxWidth: "100%" }}
      footer={
        <div className={style.conflict_actions}>
          <Button type="ghost" onClick={clearSaveConflict} disabled={isSaving}>
            {i18n.t("editor:conflict.cancel")}
          </Button>
          <Button type="ghost" onClick={() => overwriteSaved(FormAPI)} disabled={isSaving}>
            {i18n.t("editor:conflict.overwrite")}
          </Button>
          <Button onClick={copy} disabled={isSaving}>
            {i18n.t("editor:conflict.copy")}
          </Button>
        </div>
      }
    >
      <div>{savedAt ? whenOf(savedAt) : ""}</div>
    </Popup>
  );
};

export default SaveConflictPopup;
