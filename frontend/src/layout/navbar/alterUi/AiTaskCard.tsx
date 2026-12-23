/**
 * AI 작업 요청 카드(시안 「AI 작업 요청」). 보낼 때 단추 하나(「AI 작업 보내기」), 받을 때 단추 하나(「답변 가져오기」).
 * 요청문은 「요청문 보기」로만 펼친다. 함께 갈 파일은 칩으로 보이고 누르면 빼거나 다시 넣는다.
 */
import i18n from "i18n";
import { useRef, useState } from "react";
import style from "./AiTask.module.scss";
import {
  aiTaskName,
  copyAiTask,
  imageDataUrl,
  readCopiedAnswer,
  readCopiedImage,
  shareAiTask,
  takesImage,
  TAiTask,
  TAiTaskAnswer,
} from "./aiTask";

type Props = {
  task: TAiTask;
  /** 「답변 가져오기」: 서버가 초안(그림 일은 그림)으로 읽어 대화에 놓는다. 실패하면 던진다. */
  onAnswer: (answer: string | TAiTaskAnswer) => Promise<void>;
  disabled?: boolean;
};

const ICON_OUT = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7 8l5-5 5 5" />
    <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);
const ICON_IN = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7 10l5 5 5-5" />
    <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

const AiTaskCard = ({ task, onAnswer, disabled }: Props) => {
  const [off, setOff] = useState<string[]>([]);
  const [extra, setExtra] = useState<File[]>([]);
  // 보낸 표시는 기기에 남겨, 대화를 다시 열어도 「답변 가져오기」가 먼저 보이게 한다.
  const sentKey = `altsis.aiTask.sent.${task.code}`;
  const [sent, setSentState] = useState(() => {
    try {
      return window.localStorage.getItem(sentKey) === "1";
    } catch {
      return false;
    }
  });
  const setSent = (value: boolean) => {
    setSentState(value);
    try {
      window.localStorage.setItem(sentKey, value ? "1" : "0");
    } catch {
      /* 저장 못 해도 이 화면에서는 보낸 것으로 */
    }
  };
  const [showText, setShowText] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const imagePicker = useRef<HTMLInputElement>(null);
  const [pickImage, setPickImage] = useState(false);

  const files = task.files.filter((file) => !off.includes(file.name));
  const toggle = (name: string) => setOff((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  const answered = Boolean(task.answeredAt);

  const send = async () => {
    const out = await shareAiTask(task, files, extra);
    if (out === "shared" || out === "copied") setSent(true);
    setNote(out === "copied" ? i18n.t("alter:aiTask.copiedNoShare") : out === "failed" ? i18n.t("alter:aiTask.sendFailed") : "");
  };
  const copy = async () => {
    const ok = await copyAiTask(task, files);
    if (ok) setSent(true);
    setNote(ok ? i18n.t("alter:aiTask.copied") : i18n.t("alter:aiTask.copyFailed"));
  };
  // 그림 일: 복사한 그림을 먼저 읽고, 못 읽으면 「그림 고르기」(앱에서 저장한 그림)를 연다.
  const takeImage = async (blob: Blob | null) => {
    if (!blob) {
      setPickImage(true);
      setNote(i18n.t("alter:aiTask.imageReadFailed"));
      return;
    }
    setBusy(true);
    setNote("");
    try {
      await onAnswer({ image: await imageDataUrl(blob) });
      setPickImage(false);
    } catch (err: any) {
      setNote(err?.message || i18n.t("alter:aiTask.imageImportFailed"));
    } finally {
      setBusy(false);
    }
  };
  const take = async (text: string) => {
    if (!text.trim()) {
      setPaste("");
      setNote(i18n.t("alter:aiTask.answerReadFailed"));
      return;
    }
    setBusy(true);
    setNote("");
    try {
      await onAnswer(text);
      setPaste(null);
    } catch (err: any) {
      setPaste(text);
      setNote(err?.message || i18n.t("alter:aiTask.answerImportFailed"));
    } finally {
      setBusy(false);
    }
  };

  const waiting = sent || answered;
  return (
    <div className={style.card} aria-label={aiTaskName()}>
      <span className={style.label}>{answered ? i18n.t("alter:aiTask.answered") : waiting ? i18n.t("alter:aiTask.sent") : aiTaskName()}</span>
      <span className={style.title}>{task.title || aiTaskName()}</span>
      {!waiting ? (
        <div className={style.files}>
          {task.files.map((file) => (
            <button key={file.name} type="button" className={`${style.file} ${off.includes(file.name) ? style.fileOff : ""}`} aria-pressed={!off.includes(file.name)} title={i18n.t("alter:aiTask.fileToggle")} onClick={() => toggle(file.name)}>
              {file.name.replace(/\.txt$/, "")}
            </button>
          ))}
          {extra.map((file) => (
            <button key={file.name} type="button" className={style.file} title={i18n.t("alter:aiTask.fileRemove")} onClick={() => setExtra((prev) => prev.filter((f) => f !== file))}>
              {file.name} ✕
            </button>
          ))}
          <button type="button" className={style.file} onClick={() => picker.current?.click()}>
            {i18n.t("alter:aiTask.addFile")}
          </button>
          <input ref={picker} type="file" multiple hidden aria-label={i18n.t("alter:aiTask.filesToSend")} onChange={(e) => setExtra((prev) => [...prev, ...Array.from(e.target.files || [])])} />
        </div>
      ) : null}
      {!waiting && extra.length ? <span className={style.note}>{i18n.t("alter:aiTask.extraNotMasked")}</span> : null}
      {waiting ? (
        <button type="button" className={style.primary} disabled={busy || disabled} onClick={async () => (takesImage(task) ? takeImage(await readCopiedImage()) : take(await readCopiedAnswer()))}>
          {ICON_IN}{i18n.t("alter:aiTask.importAnswer")}
        </button>
      ) : (
        <button type="button" className={style.primary} disabled={disabled} onClick={() => void send()}>
          {ICON_OUT}{i18n.t("alter:aiTask.sendTask")}
        </button>
      )}
      {pickImage ? (
        <>
          <button type="button" className={style.primary} disabled={busy || disabled} onClick={() => imagePicker.current?.click()}>
            {i18n.t("alter:aiTask.pickImage")}
          </button>
          <input ref={imagePicker} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label={i18n.t("alter:aiTask.receivedImage")} onChange={(e) => void takeImage(e.target.files?.[0] || null)} />
        </>
      ) : null}
      {paste !== null ? (
        <>
          <label className={style.note} htmlFor={`ai-task-paste-${task.code}`}>
            {i18n.t("alter:aiTask.pasteAnswer")}
          </label>
          <textarea id={`ai-task-paste-${task.code}`} className={style.paste} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button type="button" className={style.primary} disabled={busy || !paste.trim()} onClick={() => void take(paste)}>
            {i18n.t("alter:aiTask.import")}
          </button>
        </>
      ) : null}
      <div className={style.links}>
        {waiting ? (
          <button type="button" className={style.link} onClick={() => void send()}>
            {i18n.t("alter:aiTask.resend")}
          </button>
        ) : (
          <button type="button" className={style.link} onClick={() => void copy()}>
            {i18n.t("alter:ui.copy")}
          </button>
        )}
        <button type="button" className={style.link} aria-expanded={showText} onClick={() => setShowText((v) => !v)}>
          {showText ? i18n.t("alter:aiTask.hideRequest") : i18n.t("alter:aiTask.showRequest")}
        </button>
      </div>
      {showText ? <pre className={style.request}>{task.text}</pre> : null}
      {note ? (
        <span className={style.note} role="status">
          {note}
        </span>
      ) : null}
    </div>
  );
};

export default AiTaskCard;
