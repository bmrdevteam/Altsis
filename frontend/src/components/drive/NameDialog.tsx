/** 새 폴더 이름과 이름 바꾸기. 파일은 형식(확장자)을 빼고 고친다. */
import { FormEvent, useState } from "react";
import i18n from "i18n";
import { messageFromError } from "hooks/_message";
import DriveDialog, { DialogButtons } from "./DriveDialog";
import style from "./drive.module.scss";

type Props = {
  title: string;
  go: string;
  initial: string;
  ext?: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
};

const NameDialog = ({ title, go, initial, ext, onSubmit, onClose }: Props) => {
  const tail = ext && initial.toLowerCase().endsWith(`.${ext.toLowerCase()}`) ? initial.slice(-ext.length - 1) : "";
  const [name, setName] = useState(tail ? initial.slice(0, -tail.length) : initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      await onSubmit(`${name.trim()}${tail}`);
      onClose();
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <DriveDialog
        title={title}
        onClose={onClose}
        footer={<DialogButtons go={go} onCancel={onClose} disabled={busy || !name.trim()} />}
      >
        <input
          className={style.input}
          data-autofocus
          aria-label={i18n.t("boards:drive.name.label")}
          aria-invalid={Boolean(error)}
          aria-describedby="drive-name-note"
          maxLength={120 - tail.length}
          value={name}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
        <p id="drive-name-note" className={error ? style.error : style.note} role={error ? "alert" : undefined}>
          {error || (tail ? i18n.t("boards:drive.name.ext", { ext: tail.slice(1) }) : "")}
        </p>
      </DriveDialog>
    </form>
  );
};

export default NameDialog;
