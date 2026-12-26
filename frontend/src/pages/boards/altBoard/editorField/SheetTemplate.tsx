import { ChangeEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { TBook } from "components/sheetBook/book";
import { blankBook, bookFromBytes, bookToFile, xlsxName } from "components/sheetBook/bookFile";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SheetFile from "components/sheetBook/SheetFile";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { leaveMessage } from "hooks/useLeaveGuard";
import useSheetFileAPI from "hooks/useSheetFileAPI";
import type { TAltFormField, TFormFileAttachment } from "types/altForm";
import { useWideScreen } from "../recordSheet/useWideScreen";
import { extraFilesOf, sheetStartOf } from "./fieldEditor";
import style from "./editorField.module.scss";

type Props = {
  field: TAltFormField;
  onChange: (attachments: TFormFileAttachment[]) => void;
};

/** 답하는 사람이 받아서 시작할 시트 */
const SheetTemplate = ({ field, onChange }: Props) => {
  const { t } = useTranslation("editor");
  const { FileAPI } = useAPIv2();
  const { RFormFile } = useSheetFileAPI();
  const wide = useWideScreen();
  const start = sheetStartOf(field);
  const [book, setBook] = useState<TBook | null>(null);
  const [busy, setBusy] = useState(false);
  const edited = useRef(false);
  const editor = useRef<TSheetEditorHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      ALERT_ERROR(error);
    } finally {
      setBusy(false);
    }
  };

  const keep = async (file: File) => {
    const data = new FormData();
    data.append("file", file);
    const { originalName, key, mimeType, size } = await FileAPI.CUploadFileForm({ data });
    onChange([{ originalName, key, mimeType, size }, ...extraFilesOf(field)]);
  };

  const open = () =>
    run(async () => {
      const opened = start ? await bookFromBytes(await RFormFile(start.key)) : blankBook(t("sheet.defaultName"));
      edited.current = false;
      setBook(opened);
    });

  const finish = () =>
    run(async () => {
      if (edited.current && editor.current) {
        await keep(await bookToFile(await editor.current.read(), xlsxName(field.label, t("mode.sheet"))));
      }
      setBook(null);
    });

  const importFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    run(async () => {
      try {
        await bookFromBytes(await file.arrayBuffer());
      } catch (error) {
        console.error(error);
        alert(t("sheet.formatFailed"));
        return;
      }
      await keep(file);
    });
  };

  const close = () => {
    if (!edited.current || window.confirm(leaveMessage())) setBook(null);
  };

  return (
    <div className={style.field}>
      <div className={style.templateHead}>
        {t("mode.sheet")}
        <span className={style.spacer} />
        <Button type="ghost" onClick={() => fileInput.current?.click()} disabled={busy}>
          {t("sheet.import")}
        </Button>
        {wide && (
          <Button type="ghost" onClick={open} disabled={busy}>
            {t("sheet.edit")}
          </Button>
        )}
        {start && (
          <Button type="ghost" onClick={() => onChange(extraFilesOf(field))} disabled={busy}>
            {t("sheet.clear")}
          </Button>
        )}
        <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={importFile} />
      </div>
      {start && (
        <div className={style.preview}>
          <SheetFile source={start.key} load={() => RFormFile(start.key)} />
        </div>
      )}
      {book && (
        <Popup
          title={
            <>
              {field.label || t("mode.sheet")}
              <span className={style.spacer} />
              <Button type="ghost" onClick={finish} disabled={busy} className={style.done}>
                {t("sheet.done")}
              </Button>
            </>
          }
          setState={close}
          closeBtn
          style={{ width: "94vw", maxWidth: "1280px" }}
        >
          <div className={style.popupPane}>
            <SheetEditor
              ref={editor}
              book={book}
              onEdit={() => {
                edited.current = true;
              }}
            />
          </div>
        </Popup>
      )}
    </div>
  );
};

export default SheetTemplate;
