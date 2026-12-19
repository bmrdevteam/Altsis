import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import WebDocFrame from "layout/navbar/alterUi/WebDocFrame";
import { webDocFromFence } from "layout/navbar/alterUi/webDoc";
import { sharedAppClient, sharedAppError, type TSharedApp } from "layout/navbar/alterUi/sharedAppClient";
import style from "./sharedAlterApp.module.scss";

type TState = { kind: "loading" } | { kind: "error"; text: string } | { kind: "ready"; app: TSharedApp };

/**
 * Alter 웹 앱 학교 안 링크로 여는 화면(/학원/학교/alter-apps/:appId). 같은 학교에 로그인한 사람만 열린다(서버가 확인).
 * 실행은 Alter 카드와 같은 막힌 창(WebDocFrame)에서 한다. 만든 사람은 여기서 링크를 끈다.
 */
const SharedAlterApp = () => {
  const { appId = "" } = useParams();
  const [state, setState] = useState<TState>({ kind: "loading" });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let live = true;
    sharedAppClient
      .open(appId)
      .then((app) => live && setState({ kind: "ready", app }))
      .catch((err) => live && setState({ kind: "error", text: sharedAppError(err, "앱을 열지 못했어요.") }));
    return () => {
      live = false;
    };
  }, [appId]);

  const app = state.kind === "ready" ? state.app : null;
  const doc = useMemo(() => {
    if (!app) return null;
    const parsed = webDocFromFence("html", app.html);
    return parsed ? { ...parsed, title: app.title || parsed.title, ...(app.version > 1 ? { version: app.version } : {}) } : null;
  }, [app]);

  const revoke = async () => {
    if (!app) return;
    try {
      await sharedAppClient.revoke(app._id);
      setState({ kind: "ready", app: { ...app, revoked: true } });
      setNotice("링크를 껐어요. 이제 다른 사람은 열 수 없어요.");
    } catch (err) {
      setNotice(sharedAppError(err, "링크를 끄지 못했어요."));
    }
  };

  if (state.kind === "loading") return <div className={style.message}>앱을 여는 중이에요</div>;
  if (state.kind === "error" || !app || !doc) {
    return <div className={style.message}>{state.kind === "error" ? state.text : "앱을 열지 못했어요."}</div>;
  }
  return (
    <div className={style.page}>
      <div className={style.head}>
        <div className={style.text}>
          <h1 className={style.title}>{app.title}</h1>
          <span className={style.meta}>
            {[app.ownerName ? `${app.ownerName} 님이 Alter로 만든 앱` : "Alter로 만든 앱", app.version > 1 ? `${app.version}판` : ""].filter(Boolean).join(" · ")}
          </span>
        </div>
        {app.isOwner && !app.revoked ? (
          <button type="button" className={style.btn} onClick={() => void revoke()}>
            링크 끄기
          </button>
        ) : null}
      </div>
      {notice ? (
        <div className={style.notice} role="status">
          {notice}
        </div>
      ) : null}
      {app.revoked ? (
        <div className={style.message}>꺼진 링크예요. 만든 사람만 이 화면을 볼 수 있어요.</div>
      ) : (
        <WebDocFrame doc={doc} className={style.frame} onLeave={() => setNotice("앱이 다른 주소로 옮겨 가려 해서 막았어요.")} />
      )}
    </div>
  );
};

export default SharedAlterApp;
