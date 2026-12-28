/**
 * @file 보드 메뉴(보드 관리 창)의 맨 위 단추 줄(#2822): 복제 · 템플릿으로 저장 · 내려받기.
 * 「템플릿으로 저장」과 「내려받기」는 담을 활동과 문서를 같은 방식으로 고른다(BoardContentPicker).
 * 템플릿과 파일에는 사람(멤버·작성 권한자)·응답·파일이 담기지 않는다 — 서버의 변환기가 뺀다.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import TemplateSaveDialog from "components/template/TemplateSaveDialog";
import { saveTemplateFile } from "components/template/templateFiles";
import style from "components/template/template.module.scss";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { templateSavedNotice } from "components/template/savedNotice";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TBoard } from "types/board";
import { TBoardPicks } from "types/template";
import BoardContentPicker from "./BoardContentPicker";

type Props = {
  board: TBoard;
  disabled?: boolean;
  onDuplicate: () => void;
};

const BoardTransferBar = ({ board, disabled = false, onDuplicate }: Props) => {
  const { t } = useTranslation(["boards", "common"]);
  const TemplateAPI = useTemplateAPI();
  const [open, setOpen] = useState<"template" | "download" | null>(null);
  const [picks, setPicks] = useState<TBoardPicks | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(null);
    setPicks(null);
  };

  const download = async () => {
    if (!picks || busy) return;
    setBusy(true);
    try {
      const { file } = await TemplateAPI.CBoardFile({
        params: { _id: board._id },
        data: picks,
      });
      saveTemplateFile(file);
      close();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={style.startBar}>
        <button
          type="button"
          className={style.outlineBtn}
          disabled={disabled}
          onClick={onDuplicate}
        >
          {t("boards:activity.duplicate")}
        </button>
        <button
          type="button"
          className={style.outlineBtn}
          disabled={disabled}
          onClick={() => setOpen("template")}
        >
          {t("boards:activity.saveAsTemplate")}
        </button>
        <button
          type="button"
          className={style.outlineBtn}
          disabled={disabled}
          onClick={() => setOpen("download")}
        >
          {t("common:template.download")}
        </button>
      </div>
      {open === "template" && (
        <TemplateSaveDialog
          kind="board"
          sourceId={board._id}
          defaultTitle={board.name || ""}
          picks={picks}
          onClose={close}
          onSaved={(_, left) => {
            close();
            alert(templateSavedNotice(left));
          }}
        >
          <BoardContentPicker boardId={board._id} onChange={setPicks} />
        </TemplateSaveDialog>
      )}
      {open === "download" && (
        <Popup
          title={t("common:template.download")}
          setState={(shown: boolean) => {
            if (!shown && !busy) close();
          }}
          closeBtn={!busy}
          style={{ maxWidth: "420px", width: "100%" }}
        >
          <div className={style.saveForm}>
            <div className={style.saveBar}>
              <button
                type="button"
                className={style.primaryBtn}
                disabled={busy || !picks}
                onClick={download}
              >
                {t("common:template.download")}
              </button>
            </div>
            <BoardContentPicker boardId={board._id} onChange={setPicks} />
          </div>
        </Popup>
      )}
    </>
  );
};

export default BoardTransferBar;
