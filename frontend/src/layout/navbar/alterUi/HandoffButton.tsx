/**
 * 「내 AI에 맡기기」(Alter 요청함, #2179 후속). 답 아래 단추를 누르면 밖으로 나갈 요청 글(학생 이름·번호를 가린 것)을
 * 그대로 보여 주고, 「요청함에 넣기」를 눌러야 요청함에 들어간다. 서버는 본 글의 지문과 같은지 다시 본다.
 * 연결한 개인 AI가 가져가 쓰고 돌려주면 이 대화에 초안 카드로 놓인다(확인을 눌러야 저장).
 */
import { useEffect, useRef, useState } from "react";
import style from "../Alter.module.scss";
import useInboxAPI from "hooks/useInboxAPI";
import { INBOX_STATUS_LABEL, TInboxPreview } from "types/alterInbox";
import type { TAlterHandoff } from "./handoff";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const HandoffButton = ({ handoff }: { handoff?: TAlterHandoff | null }) => {
  const { RHandoffPreview, CHandoff } = useInboxAPI();
  const [data, setData] = useState<TInboxPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(handoff?.requestId ? "개인 AI에 맡겼어요." : "");
  const [pagePath, setPagePath] = useState("");
  const opened = useRef(false);
  // 작업 전에 맡기기를 고른 턴은 Alter가 쓴 초안이 없다. 나갈 글을 바로 펼쳐 「요청함에 넣기」만 남긴다.
  useEffect(() => {
    if (opened.current || !handoff?.direct || !handoff.messageId || handoff.requestId) return;
    opened.current = true;
    void open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoff?.direct, handoff?.messageId, handoff?.requestId]);
  if (!handoff?.messageId) return null;

  async function open() {
    if (!handoff?.messageId) return;
    setBusy(true);
    setError("");
    try {
      setData(await RHandoffPreview(handoff.messageId));
    } catch (err) {
      setError(errorMessage(err, "요청 글을 불러오지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  const send = async () => {
    if (!data?.fingerprint) return;
    setBusy(true);
    setError("");
    try {
      const out = await CHandoff(handoff.messageId as string, data.fingerprint);
      setData(null);
      setPagePath(out.request?.pagePath || "");
      setDone("요청함에 넣었어요. 개인 AI가 요청 페이지에서 돌려주면 이 대화에 초안 카드로 놓여요.");
    } catch (err) {
      setError(errorMessage(err, "요청함에 넣지 못했어요."));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className={style.handoff} role="status">
        {done}{" "}
        {pagePath ? (
          <a href={pagePath} target="_blank" rel="noreferrer">
            요청 페이지 열기
          </a>
        ) : null}
      </div>
    );
  }
  const sent = data?.sent;
  return (
    <div className={style.handoff}>
      {!data ? (
        <button type="button" className={style.handoffButton} disabled={busy} onClick={() => void open()}>
          내 AI에 맡기기
        </button>
      ) : (
        <div className={style.handoffPreview}>
          {sent && (sent.status === "waiting" || sent.status === "taken") ? (
            <div>이미 맡긴 초안이에요({INBOX_STATUS_LABEL[sent.status]}).</div>
          ) : !data.open ? (
            <div>요청함이 꺼져 있어요. 설정의 외부 AI 연결에서 요청함을 켜 주세요.</div>
          ) : data.error ? (
            <div>{data.error}</div>
          ) : data.preview ? (
            <>
              <div>
                개인 AI로 나갈 {data.preview.kindLabel} 요청이에요
                {data.preview.target?.board ? ` (보드 「${data.preview.target.board}」)` : ""}.
                {data.preview.masked ? ` 학생 이름·번호 ${data.preview.masked}곳을 가렸어요.` : ""}
              </div>
              {data.preview.title ? <div>제목: {data.preview.title}</div> : null}
              <pre>{data.preview.brief}</pre>
            </>
          ) : null}
          <div className={style.handoffActions}>
            {data.open && data.preview && !(sent && (sent.status === "waiting" || sent.status === "taken")) ? (
              <button type="button" className={style.handoffButton} disabled={busy} onClick={() => void send()}>
                요청함에 넣기
              </button>
            ) : null}
            <button type="button" className={style.handoffButton} disabled={busy} onClick={() => setData(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
      {error ? <div role="alert">{error}</div> : null}
    </div>
  );
};

export default HandoffButton;
