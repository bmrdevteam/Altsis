import { useEffect, useRef, useState, type RefObject } from "react";
import {
  answerShape,
  copyAnswer,
  downloadAnswerFile,
  printAnswer,
  type TAnswerFileFormat,
} from "./answerExport";
import style from "./AnswerActions.module.scss";

type Props = {
  /** 화면에 보인 답 글(정리한 마크다운). 파일은 이 글로 만든다. */
  content: string;
  /** 그려진 답 본문. 서식 복사와 PDF 인쇄에 쓴다. */
  bodyRef: RefObject<HTMLElement>;
  /** 앱처럼 도는 답은 문서로 내려받을 글이 아니라 복사만 둔다. */
  copyOnly?: boolean;
};

const Icon = ({ path }: { path: string }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d={path} />
  </svg>
);
const COPY = "M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z";
const CHECK = "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z";
const FILE = "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 13h8v2H8zm0 4h8v2H8z";
const GRID = "M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z";
const PRINT = "M19 8H5a3 3 0 0 0-3 3v6h4v4h12v-4h4v-6a3 3 0 0 0-3-3zm-3 11H8v-5h8v5zm3-7a1 1 0 1 1 0-2 1 1 0 0 1 0 2zM18 3H6v4h12V3z";

/**
 * 답 아래 동작 줄. 모든 답에 복사를, 문서 같은 답에는 Word·PDF를, 표가 있는 답에는 엑셀을 둔다.
 * 무엇을 보일지는 답 글의 모양(answerShape)으로 정한다. 모델이 따로 표시하지 않아도 된다.
 */
export const AnswerActions = ({ content, bodyRef, copyOnly }: Props) => {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<TAnswerFileFormat | null>(null);
  const [error, setError] = useState("");
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!content.trim()) return null;
  const shape = answerShape(content);

  const onCopy = async () => {
    setError("");
    const ok = await copyAnswer(bodyRef.current, content);
    if (!ok) {
      setError("복사하지 못했어요. 답을 직접 골라 복사해 주세요.");
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const onDownload = async (format: TAnswerFileFormat) => {
    setError("");
    setBusy(format);
    try {
      await downloadAnswerFile(content, format);
    } catch (err) {
      setError(err instanceof Error ? err.message : "파일을 만들지 못했어요.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={style.row} role="group" aria-label="답 복사·내려받기">
      <button type="button" className={`${style.btn} ${copied ? style.done : ""}`} onClick={() => void onCopy()} title="답을 서식 그대로 복사">
        <Icon path={copied ? CHECK : COPY} />
        {copied ? "복사했어요" : "복사"}
      </button>
      {!copyOnly && shape.isDocument ? (
        <button type="button" className={style.btn} disabled={!!busy} onClick={() => void onDownload("docx")} title="Word 문서(.docx)로 받기">
          <Icon path={FILE} />
          {busy === "docx" ? "만드는 중…" : "Word"}
        </button>
      ) : null}
      {!copyOnly && shape.hasTable ? (
        <button type="button" className={style.btn} disabled={!!busy} onClick={() => void onDownload("xlsx")} title="표를 엑셀(.xlsx)로 받기">
          <Icon path={GRID} />
          {busy === "xlsx" ? "만드는 중…" : "엑셀"}
        </button>
      ) : null}
      {!copyOnly && shape.isDocument ? (
        <button type="button" className={style.btn} onClick={() => printAnswer(bodyRef.current, content)} title="인쇄 창에서 「PDF로 저장」을 고르세요">
          <Icon path={PRINT} />
          PDF
        </button>
      ) : null}
      {error ? (
        <div className={style.error} role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
};

export default AnswerActions;
