import i18n from "i18n";
import { SyntheticEvent, memo, useRef, useState } from "react";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TSchoolFormArchiveField } from "types/schools";
import style from "style/pages/archive.module.scss";
import { maxBytesOf } from "./archiveLimits";
import { TextCell } from "./table/ArchiveCell";
import EditorTag, { CellEditor, toneClass } from "./table/EditorTag";
import tableStyle from "./table/archiveTable.module.scss";
import { ArchiveRow, ROW_KEY } from "./useArchiveRecords";
import useArchiveFileUrl from "./useArchiveFileUrl";
import DriveAttach from "components/drive/attach/DriveAttach";
import { isPictureName } from "components/drive/attach/attachFiles";
import useArchiveUpload, { IMAGE_ACCEPT, TArchiveFile } from "./useArchiveUpload";

export type ObjectFieldActions = {
  edit: (key: string, label: string, value: any) => void;
  /** 파일은 넣거나 지우면 바로 저장한다 */
  putFile: (key: string, label: string, file: TArchiveFile | undefined) => void;
  focus: (row: ArchiveRow, label: string | null) => void;
};

type Props = {
  /** 기록 항목 이름 */
  label: string;
  field: TSchoolFormArchiveField;
  row: ArchiveRow;
  editable: boolean;
  editor?: CellEditor;
  lit?: boolean;
  /** 늘 같은 객체를 넘겨야 고치지 않은 칸을 다시 그리지 않는다 */
  act: ObjectFieldActions;
};

/** 단일 기록의 파일·사진 칸 */
const FileField = ({ label, field, row, editable, act }: Props) => {
  const upload = useArchiveUpload();
  const fileUrl = useArchiveFileUrl(label);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const image = field.type === "file-image";
  const file: TArchiveFile | undefined = row[field.label]?.key ? row[field.label] : undefined;

  const put = async (picked?: File) => {
    if (!picked) return;
    setBusy(true);
    const uploaded = await upload(picked, image);
    setBusy(false);
    if (uploaded) act.putFile(row[ROW_KEY], field.label, uploaded);
  };
  /** 서명 주소가 지났으면 한 번만 새로 받아 이 사진에 넣는다. 기록이 바뀐 것이 아니다. */
  const renew = async (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!file || img.dataset.renewed === file.key) return;
    img.dataset.renewed = file.key;
    try {
      img.src = await fileUrl(file, row._id, field.label, true);
    } catch {
      /* 읽지 못하면 이름만 보인다. */
    }
  };
  const download = async () => {
    if (!file) return;
    try {
      const anchor = document.createElement("a");
      anchor.href = await fileUrl(file, row._id, field.label, false);
      anchor.download = file.originalName;
      anchor.click();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div className={style.file_field}>
      {file && (
        <div className={style.file_body}>
          {image && <img key={file.key} src={file.preSignedUrl} onError={renew} alt={file.originalName} />}
          <button type="button" className={style.file_name} onClick={() => void download()}>
            {file.originalName || i18n.t("pages:archive.conflict.file")}
          </button>
        </div>
      )}
      {editable && (
        <div className={style.file_actions}>
          <Button type="ghost" disabled={busy} onClick={() => input.current?.click()}>
            {i18n.t(file ? "pages:archive.change" : "pages:archive.upload")}
          </Button>
          {!busy && <DriveAttach max={1} accepts={image ? isPictureName : undefined} onFiles={([picked]) => put(picked)} />}
          {file && (
            <Button type="ghost" disabled={busy} onClick={() => act.putFile(row[ROW_KEY], field.label, undefined)}>
              {i18n.t("pages:archive.delete")}
            </Button>
          )}
          <input
            ref={input}
            type="file"
            hidden
            accept={image ? IMAGE_ACCEPT : undefined}
            onChange={(e) => {
              void put(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      )}
    </div>
  );
};

/** 단일 기록의 한 칸. 관리 화면과 본인 화면이 함께 쓴다. */
const ArchiveObjectField = (props: Props) => {
  const { field, row, editable, editor, lit, act } = props;
  const isFile = field.type === "file" || field.type === "file-image";
  const marks = [style.field, editor && `${tableStyle.edited} ${toneClass(editor.tone)}`, lit && tableStyle.flash];
  return (
    <div
      className={marks.filter(Boolean).join(" ")}
      onFocus={editable && !isFile ? () => act.focus(row, field.label) : undefined}
      onBlur={editable && !isFile ? () => act.focus(row, null) : undefined}
    >
      <div className={style.label}>{field.label}</div>
      {isFile ? (
        <FileField {...props} />
      ) : (
        <div className={style.text}>
          {editable ? (
            <TextCell
              value={row[field.label]}
              max={maxBytesOf(field)}
              name={`${row.userName ?? ""} ${field.label}`.trim()}
              onChange={(value) => act.edit(row[ROW_KEY], field.label, value)}
            />
          ) : (
            <div className={tableStyle.plain}>{String(row[field.label] ?? "")}</div>
          )}
        </div>
      )}
      {editor && <EditorTag editor={editor} />}
    </div>
  );
};

export default memo(ArchiveObjectField);
