import { ChangeEvent, RefObject, useRef, useState } from "react";
import DriveAttach from "components/drive/attach/DriveAttach";
import { namesOf } from "components/drive/attach/attachFiles";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { takesDraft, TSourceMode } from "components/editorModes/editorModes";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { leaveMessage } from "hooks/useLeaveGuard";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import type { TAltFormField, TFormFileAttachment } from "types/altForm";
import { startOf } from "./fieldEditor";
import SourceAlterButton from "./SourceAlterButton";
import useFieldAlter from "./useFieldAlter";
import style from "./editorField.module.scss";

type Props = {
  mode: TSourceMode;
  field: TAltFormField;
  onChange: (attachments: TFormFileAttachment[]) => void;
};

/** 답하는 사람이 받아서 시작할 원본 */
const SourceTemplate = ({ mode, field, onChange }: Props) => {
  const { t } = useTranslation("editor");
  const { FileAPI } = useAPIv2();
  const { RFormFile } = useSourceFileAPI();
  const start = startOf(field, mode);
  const others = (field.attachments || []).filter((file) => file !== start);
  const source = SOURCES[mode];
  const [opened, setOpened] = useState<TSourceContent | null>(null);
  const [busy, setBusy] = useState(false);
  const edited = useRef(false);
  const editor = useRef<TSourceHandle>(null);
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
    onChange([{ originalName, key, mimeType, size }, ...others]);
  };

  const open = () =>
    run(async () => {
      const content = start ? await source.fromBytes(await RFormFile(start.key)) : source.fromText("");
      edited.current = false;
      setOpened(content);
    });

  const finish = () =>
    run(async () => {
      if (edited.current && editor.current) {
        await keep(await source.toFile(await editor.current.read(), field.label));
      }
      setOpened(null);
    });

  const importFile = (file?: File) => {
    if (!file) return;
    run(async () => {
      let content: TSourceContent;
      try {
        content = await source.fromBytes(await file.arrayBuffer());
      } catch (error) {
        console.error(error);
        alert(t(source.unreadable));
        return;
      }
      // 엑셀·파워포인트·한글은 받은 그대로 두고, HTML은 짝을 맞춘 파일로 만든다
      await keep(source.keepsFile ? file : await source.toFile(content, file.name.replace(/\.[^.]+$/, "")));
    });
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    importFile(file);
  };

  const close = () => {
    if (!edited.current || window.confirm(leaveMessage())) setOpened(null);
  };

  return (
    <div className={style.field}>
      <div className={style.templateHead}>
        {t(`mode.${mode}`)}
        <span className={style.spacer} />
        <Button type="ghost" onClick={() => fileInput.current?.click()} disabled={busy}>
          {t(`${mode}.import`)}
        </Button>
        {!busy && <DriveAttach max={1} accepts={namesOf(source.accept)} onFiles={([file]) => importFile(file)} />}
        <Button type="ghost" onClick={open} disabled={busy}>
          {t("sheet.edit")}
        </Button>
        {start && (
          <Button type="ghost" onClick={() => onChange(others)} disabled={busy}>
            {t("sheet.clear")}
          </Button>
        )}
        <input ref={fileInput} type="file" accept={source.accept} hidden onChange={chooseFile} />
      </div>
      {start && (
        <div className={style.preview}>
          <SourceFile mode={mode} source={start.key} load={() => RFormFile(start.key)} />
        </div>
      )}
      {opened !== null && (
        <Popup
          title={
            <>
              {field.label || t(`mode.${mode}`)}
              <span className={style.spacer} />
              {takesDraft(mode) && <SourceAlterButton />}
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
            <TemplateEditor
              editor={editor}
              mode={mode}
              label={field.label ?? ""}
              content={opened}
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

type EditorProps = { editor: RefObject<TSourceHandle>; mode: TSourceMode; label: string; content: TSourceContent; onEdit: () => void };

/** 창 안의 고치는 칸. 열려 있는 동안 Alter가 이 칸에 초안을 넣는다. */
const TemplateEditor = ({ editor, mode, label, content, onEdit }: EditorProps) => {
  useFieldAlter({ mode, editor, label });
  return <SourceEditor ref={editor} mode={mode} content={content} className={style.fill} onEdit={onEdit} />;
};

export default SourceTemplate;
