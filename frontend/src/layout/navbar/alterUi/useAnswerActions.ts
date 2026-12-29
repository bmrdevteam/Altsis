import i18n from "i18n";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { copyAnswer, downloadAnswerFile, printAnswer, type TAnswerFileFormat } from "./answerExport";

export type TAnswerNotice = { tone: "info" | "done" | "error"; text: string } | null;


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
    flash(ok ? { tone: "done", text: i18n.t("alter:ui.copied") } : { tone: "error", text: i18n.t("alter:answer.copyFailedSelect") });
    return ok;
  }, [bodyRef, content, rendered, flash]);

  const download = useCallback(
    async (format: TAnswerFileFormat) => {
      setBusy(format);
      flash({ tone: "info", text: i18n.t(`alter:answer.fileMaking.${format}`) }, 60000);
      try {
        await downloadAnswerFile(content, format);
        flash({ tone: "done", text: i18n.t(`alter:answer.fileDone.${format}`) });
      } catch (err) {
        flash({ tone: "error", text: err instanceof Error ? err.message : i18n.t("alter:answer.fileFailed") });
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
