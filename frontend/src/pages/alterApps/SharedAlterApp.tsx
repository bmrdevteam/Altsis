import i18n from "i18n";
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
      .catch((err) => live && setState({ kind: "error", text: sharedAppError(err, i18n.t("pages:alterApps.openFailed")) }));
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
      setNotice(i18n.t("pages:alterApps.linkOff"));
    } catch (err) {
      setNotice(sharedAppError(err, i18n.t("pages:alterApps.linkOffFailed")));
    }
  };

  if (state.kind === "loading") return <div className={style.message}>{i18n.t("pages:alterApps.opening")}</div>;
  if (state.kind === "error" || !app || !doc) {
    return <div className={style.message}>{state.kind === "error" ? state.text : i18n.t("pages:alterApps.openFailed")}</div>;
  }
  return (
    <div className={style.page}>
      <div className={style.head}>
        <div className={style.text}>
          <h1 className={style.title}>{app.title}</h1>
          <span className={style.meta}>
            {[app.ownerName ? i18n.t("pages:alterApps.madeBy", { name: app.ownerName }) : i18n.t("pages:alterApps.made"), app.version > 1 ? i18n.t("pages:alterApps.edition", { n: app.version }) : ""].filter(Boolean).join(" · ")}
          </span>
        </div>
        {app.isOwner && !app.revoked ? (
          <button type="button" className={style.btn} onClick={() => void revoke()}>
            {i18n.t("pages:alterApps.turnOff")}
          </button>
        ) : null}
      </div>
      {notice ? (
        <div className={style.notice} role="status">
          {notice}
        </div>
      ) : null}
      {app.revoked ? (
        <div className={style.message}>{i18n.t("pages:alterApps.offNotice")}</div>
      ) : (
        <WebDocFrame doc={doc} className={style.frame} onLeave={() => setNotice(i18n.t("pages:alterApps.blockedLeave"))} />
      )}
    </div>
  );
};

export default SharedAlterApp;
