/** 메모지를 쓰고 고치는 칸. 「알림」을 켜면 날짜와 시각이 나오고, 파일은 저장할 때 올린다. */
import { useEffect, useMemo, useRef, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { isPicture } from "components/drive/file/imageThumb";
import { FILE_LIMIT_BYTES, sizeText } from "components/drive/driveView";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TDriveItem } from "types/drive";
import { TNote, TNoteInput } from "types/note";
import NoteFiles from "./NoteFiles";
import { alarmInstant, alarmOf, firstAlarm, TAlarm } from "./noteTime";
import { confirmRemove } from "./noteRemove";
import { dropNoteFiles, uploadNoteFiles } from "./noteUpload";
import style from "./notes.module.scss";

/** 서버의 값과 같다(services/personalNotes.js, noteFiles.js) */
const TEXT_MAX = 2000;
const FILES_MAX = 10;

/** 새 메모지를 무엇부터 시작하나: 글, 알림을 켠 채, 파일 고르기 */
export type TNoteStart = "text" | "alarm" | "file";

type Props = {
  /** 없으면 새로 쓴다 */
  note: TNote | null;
  start?: TNoteStart;
  pictureOf: (item: TDriveItem) => string | undefined;
  /** 실패하면 던진다. 쓰던 것은 남는다 */
  onSave: (input: TNoteInput) => Promise<void>;
  onRemove?: () => void;
  onClose: () => void;
};

const NoteForm = ({ note, start = "text", pictureOf, onSave, onRemove, onClose }: Props) => {
  const { currentUser } = useAuth();
  const canAttach = useDriveEnabled() && !currentUser?.isParent;
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(note?.text ?? "");
  const [alarm, setAlarm] = useState<TAlarm | null>(note?.at ? alarmOf(note.at) : start === "alarm" ? firstAlarm() : null);
  const [kept, setKept] = useState<TDriveItem[]>(note?.files ?? []);
  const [picked, setPicked] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  /** 이 창에서 올린 것. 메모지에 붙지 않으면 치운다 */
  const uploaded = useRef(new Set<string>());

  const previews = useMemo(() => new Map(picked.filter(({ name }) => isPicture(name)).map((file) => [file, URL.createObjectURL(file)])), [picked]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  // autoFocus는 커서를 글 맨 앞에 둔다. 이어 쓸 수 있게 끝으로 옮긴다
  useEffect(() => {
    const area = body.current;
    if (!area) return;
    area.setSelectionRange(area.value.length, area.value.length);
    area.scrollTop = area.scrollHeight;
  }, []);

  useEffect(() => {
    if (start === "file") input.current?.click();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasContent = Boolean(text.trim()) || kept.length + picked.length > 0;
  const canSave = hasContent && !isSaving && (!alarm || Boolean(alarm.date && alarm.time));

  const pick = (files: File[]) => {
    const small = files.filter(({ size }) => size <= FILE_LIMIT_BYTES);
    const room = FILES_MAX - kept.length - picked.length;
    if (small.length < files.length) alert(i18n.t("common:note.tooBig", { size: sizeText(FILE_LIMIT_BYTES) }));
    else if (small.length > room) alert(i18n.t("common:note.tooMany", { n: FILES_MAX }));
    setPicked((now) => [...now, ...small.slice(0, Math.max(0, room))]);
  };

  const isChanged = () =>
    text.trim() !== (note?.text ?? "") ||
    picked.length > 0 ||
    kept.map(({ id }) => id).join() !== (note?.files ?? []).map(({ id }) => id).join() ||
    (alarm ? alarmInstant(alarm, note?.at ?? null) : null) !== (note?.at ?? null);

  const close = () => {
    if (isSaving || (isChanged() && !window.confirm(i18n.t("common:note.discard")))) return;
    dropNoteFiles(Array.from(uploaded.current));
    onClose();
  };

  const remove = () => {
    if (!confirmRemove(kept)) return;
    dropNoteFiles(Array.from(uploaded.current));
    onRemove?.();
  };

  const save = async () => {
    if (!canSave) return;
    setIsSaving(true);
    const ids = kept.map(({ id }) => id);
    try {
      await uploadNoteFiles(picked, (item, file) => {
        uploaded.current.add(item.id);
        ids.push(item.id);
        // 다음 파일에서 막혀도 다시 저장할 때 또 올리지 않는다.
        setKept((now) => [...now, item]);
        setPicked((now) => now.filter((one) => one !== file));
      });
      await onSave({ text: text.trim(), at: alarm && alarmInstant(alarm, note?.at ?? null), ...(canAttach ? { files: ids } : {}) });
      dropNoteFiles(Array.from(uploaded.current).filter((id) => !ids.includes(id)));
      onClose();
    } catch (error) {
      ALERT_ERROR(error);
      setIsSaving(false);
    }
  };

  const without = <T,>(list: T[], gone: T) => list.filter((one) => one !== gone);

  return (
    <form
      className={`${style.form} ${alarm ? style.alarmed : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) close();
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void save();
      }}
    >
      <textarea
        ref={body}
        className={style.input}
        rows={3}
        maxLength={TEXT_MAX}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={i18n.t("common:note.title")}
        autoFocus
      />
      <NoteFiles
        files={[
          ...kept.map((item) => ({ key: item.id, name: item.name, picture: pictureOf(item), onRemove: () => setKept((now) => without(now, item)) })),
          ...picked.map((file, i) => ({ key: `${i}:${file.name}`, name: file.name, picture: previews.get(file), onRemove: () => setPicked((now) => without(now, file)) })),
        ]}
      />
      {alarm && (
        <div className={style.alarm}>
          <input type="date" value={alarm.date} onChange={(event) => setAlarm({ ...alarm, date: event.target.value })} aria-label={i18n.t("common:note.date")} />
          <input type="time" value={alarm.time} onChange={(event) => setAlarm({ ...alarm, time: event.target.value })} aria-label={i18n.t("common:note.time")} />
        </div>
      )}
      <div className={style.tools}>
        <button type="button" className={style.tool} aria-pressed={Boolean(alarm)} onClick={() => setAlarm(alarm ? null : firstAlarm())}>
          <Svg type="notification" width="16px" height="16px" />
          {i18n.t("common:note.alarm")}
        </button>
        {canAttach && (
          <button type="button" className={style.tool} onClick={() => input.current?.click()}>
            <Svg type="paperclip" width="16px" height="16px" />
            {i18n.t("common:note.attach")}
          </button>
        )}
        <span className={style.space} />
        {onRemove && (
          <button type="button" className={style.icon} onClick={remove} disabled={isSaving} aria-label={i18n.t("common:note.remove")} title={i18n.t("common:note.remove")}>
            <Svg type="trash" width="16px" height="16px" />
          </button>
        )}
        <button type="button" className={style.icon} onClick={close} disabled={isSaving} aria-label={i18n.t("common:note.close")} title={i18n.t("common:note.close")}>
          <Svg type="x" width="16px" height="16px" />
        </button>
        <button type="submit" className={style.save} disabled={!canSave}>
          {i18n.t(isSaving ? "common:note.saving" : "common:note.save")}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="note-file-input"
        onChange={(event) => {
          pick(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
    </form>
  );
};

export default NoteForm;
