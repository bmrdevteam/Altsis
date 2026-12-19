import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { copyAnswer, downloadAnswerFile, printAnswer, type TAnswerFileFormat } from "./answerExport";

export type TAnswerNotice = { tone: "info" | "done" | "error"; text: string } | null;

const FORMAT_LABEL: Record<TAnswerFileFormat, string> = { docx: "Word", xlsx: "엑셀" };

/**
 * 답 복사·내려받기·PDF를 한 곳에서. 길게 누른 메뉴와 전체 보기 시트가 같은 동작을 쓴다.
 * @param bodyRef 그려진 답 본문(서식 복사·인쇄에 쓴다)
 * @param rendered 본문이 화면에 그려져 있으면 true. 접힌 카드의 숨은 본문이면 false(복사 글을 답 글에서 만든다).
 */
export const useAnswerActions = (content: string, bodyRef: RefObject<HTMLElement>, rendered = true) => {
  const [notice, setNotice] = useState<TAnswerNotice>(null);
  const [busy, setBusy] = useState<TAnswerFileFormat | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flash = useCallback((next: TAnswerNotice, ms = 2000) => {
    window.clearTimeout(timer.current);
    setNotice(next);
    if (next && next.tone !== "error") timer.current = window.setTimeout(() => setNotice(null), ms);
  }, []);

  const copy = useCallback(async () => {
    const ok = await copyAnswer(bodyRef.current, content, { rendered });
    flash(ok ? { tone: "done", text: "복사했어요" } : { tone: "error", text: "복사하지 못했어요. 텍스트 선택으로 직접 골라 복사해 주세요." });
    return ok;
  }, [bodyRef, content, rendered, flash]);

  const download = useCallback(
    async (format: TAnswerFileFormat) => {
      setBusy(format);
      flash({ tone: "info", text: `${FORMAT_LABEL[format]} 파일을 만드는 중이에요…` }, 60000);
      try {
        await downloadAnswerFile(content, format);
        flash({ tone: "done", text: `${FORMAT_LABEL[format]} 파일을 받았어요` });
      } catch (err) {
        flash({ tone: "error", text: err instanceof Error ? err.message : "파일을 만들지 못했어요." });
      } finally {
        setBusy(null);
      }
    },
    [content, flash]
  );

  const print = useCallback(() => printAnswer(bodyRef.current, content), [bodyRef, content]);

  return { notice, busy, copy, download, print, clearNotice: () => flash(null) };
};

export default useAnswerActions;
