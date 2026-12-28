/** 연 파일의 이름. 고칠 수 있는 사람이 누르면 그 자리에서 바꾼다. 형식(확장자)은 빼고 고친다. */
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { messageFromError } from "hooks/_message";
import { nameParts } from "../driveView";
import style from "./driveFile.module.scss";

type Props = {
  name: string;
  ext?: string;
  /** 없으면 보기만 한다 */
  onRename?: (name: string) => Promise<void>;
};

const FileTitle = ({ name, ext, onRename }: Props) => {
  const { stem, tail } = nameParts(name, ext);
  /** 고치는 중인 글. null이면 고치지 않는다 */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const toButton = useRef(false);
  const editing = draft !== null;

  // 글쇠로 끝냈으면 초점이 사라지지 않게 이름으로 돌린다
  useEffect(() => {
    if (!editing && toButton.current) button.current?.focus();
    toButton.current = false;
  }, [editing]);

  const close = (byKey: boolean) => {
    toButton.current = byKey;
    setDraft(null);
    setError("");
  };
  const commit = async (byKey: boolean) => {
    if (busy || draft === null || !onRename) return;
    const next = draft.trim();
    if (!next || next === stem) {
      close(byKey);
      return;
    }
    setBusy(true);
    try {
      await onRename(`${next}${tail}`);
      close(byKey);
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!onRename) return <h2 title={name}>{name}</h2>;
  if (!editing) {
    return (
      <h2>
        <button ref={button} type="button" className={style.title} title={`${name}\n${i18n.t("boards:drive.name.rename")}`} onClick={() => setDraft(stem)}>
          <span>{name}</span>
          <Svg type="edit" width="16px" height="16px" />
        </button>
      </h2>
    );
  }
  return (
    <form
      className={style.titleForm}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        commit(true);
      }}
    >
      <input
        // 이름을 눌러 연 칸이라 바로 쓸 수 있어야 한다
        autoFocus
        aria-label={i18n.t("boards:drive.name.label")}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "drive-title-error" : undefined}
        maxLength={120 - tail.length}
        readOnly={busy}
        value={draft}
        onFocus={(event) => event.target.select()}
        onBlur={() => commit(false)}
        onChange={(event) => {
          setDraft(event.target.value);
          setError("");
        }}
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.stopPropagation();
          close(true);
        }}
      />
      {tail && <span>{tail}</span>}
      {error && (
        <p id="drive-title-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
};

export default FileTitle;
