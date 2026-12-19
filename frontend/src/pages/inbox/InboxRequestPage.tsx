/**
 * 요청 한 건 페이지(Alter 요청함, 2026-12-19). 로그인 없이 주소의 비밀로 연다.
 * 선생님의 개인 AI(피클·그록봇·제미나이 앱)나 선생님이 가린 요청 글을 읽고, 쓴 초안을 이 페이지에서 돌려준다.
 * 돌려준 초안은 선생님의 Alter 대화에 초안·확인 카드로만 놓이고, 저장은 선생님이 Altsis에서 누른다.
 * 칸 이름(「제목」「본문」「활동 JSON」)은 서버의 쓰는 법(pageGuide)과 같게 둔다. 앱이 이름으로 칸을 찾는다.
 */
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import useInboxAPI from "hooks/useInboxAPI";
import style from "style/pages/inbox/request.module.scss";
import { INBOX_STATUS_LABEL, TInboxRequestPage } from "types/alterInbox";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const newKey = () => `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const InboxRequestPage = () => {
  const { token = "" } = useParams();
  const { RInboxPage, CInboxPage } = useInboxAPI();
  const [page, setPage] = useState<TInboxRequestPage | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [json, setJson] = useState("");
  const [from, setFrom] = useState("");
  const [key] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    RInboxPage(token)
      .then((data) => {
        setPage(data);
        setTitle(data.title || "");
      })
      .catch((err) => setError(errorMessage(err, "요청을 열지 못했습니다.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const submit = async () => {
    if (!page) return;
    setBusy(true);
    setError("");
    try {
      const data =
        page.kind === "document"
          ? { title, content, from, idempotencyKey: key }
          : { json, from, idempotencyKey: key };
      const out = await CInboxPage(token, data);
      setDone(`${out.summary} 선생님이 Altsis에서 확인을 눌러야 저장됩니다.`);
    } catch (err) {
      setError(errorMessage(err, "초안을 돌려주지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={style.page}>
      <section className={style.card} aria-label="Alter 요청">
        <h1 className={style.title}>
          {page ? `${page.kindLabel} 초안 요청${page.title ? `: ${page.title}` : ""}` : "Alter 요청"}
        </h1>
        {error ? (
          <p className={style.error} role="alert">
            {error}
          </p>
        ) : null}
        {page ? (
          <>
            <p className={style.muted}>
              상태: {INBOX_STATUS_LABEL[page.status] || page.status}
              {page.target?.board ? ` · 보드 「${page.target.board}」` : ""}
              {page.reason ? ` · ${page.reason}` : ""}
            </p>
            <h2 className={style.muted}>요청</h2>
            <pre className={style.brief} aria-label="요청">
              {page.brief}
            </pre>
            <p className={style.muted}>{page.guide}</p>
            {done ? (
              <p className={style.done} role="status">
                {done}
              </p>
            ) : page.accepting ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                {page.kind === "document" ? (
                  <>
                    <label className={style.field}>
                      제목
                      <input name="title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
                    </label>
                    <label className={style.field}>
                      본문
                      <textarea name="content" value={content} onChange={(e) => setContent(e.target.value)} />
                    </label>
                  </>
                ) : (
                  <label className={style.field}>
                    활동 JSON
                    <textarea name="json" value={json} onChange={(e) => setJson(e.target.value)} />
                  </label>
                )}
                <label className={style.field}>
                  쓴 앱 (선택, 예: 피클)
                  <input name="from" value={from} maxLength={40} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <div className={style.actions}>
                  <button type="submit" disabled={busy}>
                    초안 돌려주기
                  </button>
                </div>
              </form>
            ) : (
              <p className={style.muted}>이 요청은 지금 초안을 받지 않습니다.</p>
            )}
          </>
        ) : null}
      </section>
    </main>
  );
};

export default InboxRequestPage;
