/** 고치는 파일의 제목 칸. 맨 윗줄에 놓이고, 좁은 화면에서는 단추 아랫줄로 내려간다. 형식(확장자)은 바꾸지 않아 보이지 않는다. */
import { forwardRef, KeyboardEvent, useEffect, useImperativeHandle, useRef, useState } from "react";
import i18n from "i18n";
import { messageFromError } from "hooks/_message";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TDriveItem } from "types/drive";
import DriveIcon from "../DriveIcon";
import { nameParts } from "../driveView";
import style from "./driveFile.module.scss";

export type TTitleHandle = {
  /** 치던 제목으로 바꾼다. 초점이 떠날 때도 저절로 바뀐다 */
  commit: () => void;
};

type Props = {
  item: Pick<TDriveItem, "name" | "kind" | "fileType" | "ext">;
  /** 아직 이름을 짓지 않은 새 파일이면, 칸을 누를 때 이름을 통째로 골라 바로 새로 쓴다 */
  unnamed?: boolean;
  /** 없으면 보기만 한다 */
  onRename?: (name: string) => Promise<void>;
};

const FileTitle = forwardRef<TTitleHandle, Props>(({ item, unnamed, onRename }, ref) => {
  const { stem, tail } = nameParts(item.name, item.ext);
  /** 아직 바꾸지 않은 글. null이면 지금 이름 그대로다 */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const closed = useRef(false);
  const latest = useRef(() => {});
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      // 휴대폰의 뒤로 가기로 나가면 초점이 떠나는 일 없이 칸이 사라진다. 치던 제목을 그때 바꾼다.
      latest.current();
    };
  }, []);

  const reset = () => {
    setDraft(null);
    setError("");
  };
  const commit = async () => {
    if (busy.current || draft === null || !onRename) return;
    const next = draft.trim();
    if (!next || next === stem) {
      reset();
      return;
    }
    busy.current = true;
    try {
      await onRename(`${next}${tail}`);
      reset();
    } catch (err) {
      // 제목을 고치고 바로 나갔으면 이 칸이 없으니 따로 알린다
      if (closed.current) ALERT_ERROR(err);
      else setError(messageFromError(err));
    } finally {
      busy.current = false;
    }
  };
  // 까닭을 보고도 고치지 않고 나갔으면 다시 보내지 않는다
  latest.current = () => {
    if (!error) commit();
  };
  useImperativeHandle(ref, () => ({ commit }));
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") commit();
    if (event.key === "Escape" && draft !== null) {
      event.stopPropagation();
      reset();
    }
  };

  return (
    <div className={style.titleRow}>
      <DriveIcon item={item} size={32} />
      <input
        className={style.titleInput}
        aria-label={i18n.t("boards:compose.titleAria")}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "drive-title-error" : undefined}
        placeholder={i18n.t("boards:compose.untitled")}
        title={item.name}
        maxLength={120 - tail.length}
        readOnly={!onRename}
        value={draft ?? stem}
        onChange={(event) => {
          setDraft(event.target.value);
          setError("");
        }}
        onFocus={(event) => unnamed && event.target.select()}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {error && (
        <p id="drive-title-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});
FileTitle.displayName = "FileTitle";

export default FileTitle;
