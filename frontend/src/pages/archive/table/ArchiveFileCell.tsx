import i18n from "i18n";
import { DragEvent, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import DriveAttach from "components/drive/attach/DriveAttach";
import { isPictureName } from "components/drive/attach/attachFiles";
import useArchiveUpload, { IMAGE_ACCEPT, TArchiveFile } from "../useArchiveUpload";
import style from "./archiveTable.module.scss";

type Props = {
  file?: TArchiveFile;
  image: boolean;
  name: string;
  editable: boolean;
  onChange: (file: TArchiveFile | undefined) => void;
  onOpen: (file: TArchiveFile) => void;
  onBusy?: (busy: boolean) => void;
};

/** 파일 칸: 고르거나 끌어다 놓아 넣고, 이름을 누르면 연다. 칸 하나에 파일 하나. */
const ArchiveFileCell = ({ file, image, name, editable, onChange, onOpen, onBusy }: Props) => {
  const upload = useArchiveUpload();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const put = async (picked: File | undefined) => {
    if (!picked || busy) return;
    setBusy(true);
    onBusy?.(true);
    const uploaded = await upload(picked, image);
    setBusy(false);
    onBusy?.(false);
    if (uploaded) onChange(uploaded);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void put(e.dataTransfer.files[0]);
  };
  const dragging = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(on);
  };

  const chip = file && (
    <button type="button" className={style.file} title={file.originalName} onClick={() => onOpen(file)}>
      <Svg type={image ? "image" : "paperclip"} width="15px" height="15px" />
      <span>{file.originalName || i18n.t("pages:archive.conflict.file")}</span>
    </button>
  );
  if (!editable) return <div className={style.fileCell}>{chip}</div>;

  return (
    <div
      className={`${style.cell} ${style.fileCell} ${over ? style.dropping : ""}`}
      onDragOver={dragging(true)}
      onDragLeave={dragging(false)}
      onDrop={drop}
    >
      {chip ? (
        <>
          {chip}
          <button
            type="button"
            className={style.icon}
            aria-label={i18n.t("pages:archive.removeOf", { name: file?.originalName })}
            onClick={() => onChange(undefined)}
          >
            <Svg type="x" width="15px" height="15px" />
          </button>
        </>
      ) : (
        <button type="button" className={style.put} disabled={busy} aria-label={name} onClick={() => input.current?.click()}>
          <Svg type={image ? "image" : "paperclip"} width="15px" height="15px" />
          {busy ? i18n.t("pages:archive.table.uploading") : i18n.t(image ? "pages:archive.table.photo" : "pages:archive.conflict.file")}
        </button>
      )}
      {!chip && !busy && (
        <DriveAttach iconOnly className={style.icon} max={1} accepts={image ? isPictureName : undefined} onFiles={([picked]) => put(picked)} />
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
  );
};

export default ArchiveFileCell;
