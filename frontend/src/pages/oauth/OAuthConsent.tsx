/**
 * 외부 AI 앱(Claude·ChatGPT 등) 연결 동의. 앱이 /api/oauth/authorize로 보낸 사람을 서버가 여기로 넘긴다.
 * 허용하면 그 앱이 내 권한과 고른 학교·학기로 Altsis 도구를 쓴다(쓰기는 초안만, 저장은 Altsis에서 확인).
 * 토큰은 이 화면을 지나지 않는다.
 */
import { messageFromResponseOrError } from "hooks/_message";
import i18n from "i18n";
import { alterToolLabel } from "utils/alterToolLabel";
import UserTextTrans from "i18n/UserTextTrans";
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import useOAuthAppsAPI from "hooks/useOAuthAppsAPI";
import style from "style/pages/oauth/consent.module.scss";
import { TOAuthConsentInfo } from "types/alterOAuthApps";
import { forgetConsent, rememberConsent } from "./pendingConsent";
import { consentSeasons } from "./consentSeasons";

const errorMessage = messageFromResponseOrError;

const OAuthConsent = () => {
  const { currentUser, currentSeason } = useAuth();
  const { RConsent, CConsent } = useOAuthAppsAPI();
  const [params] = useSearchParams();
  const request = params.get("request") || "";
  const [info, setInfo] = useState<TOAuthConsentInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const choices = consentSeasons(currentUser, currentSeason?._id);
  const [picked, setPicked] = useState("");
  const season = picked || choices[0]?.season || currentSeason?._id || "";
  const seasonLabel = choices.find((one) => one.season === season)?.label || "";

  useEffect(() => {
    if (!currentUser || !request) return;
    forgetConsent();
    RConsent(request)
      .then(setInfo)
      .catch((err) => setError(errorMessage(err, i18n.t("common:oauth.readFailed"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?._id, request]);

  if (!currentUser) {
    if (request) rememberConsent(request);
    return <Navigate to="/login" replace />;
  }

  const decide = async (approve: boolean) => {
    setBusy(true);
    setError("");
    try {
      const { redirect } = await CConsent({ request, season, approve });
      window.location.assign(redirect);
    } catch (err) {
      setError(errorMessage(err, i18n.t("common:oauth.connectFailed")));
      setBusy(false);
    }
  };

  return (
    <main className={style.page}>
      <section className={style.card} aria-label={i18n.t("common:oauth.aria")}>
        <h1 className={style.title}>{i18n.t("common:oauth.title")}</h1>
        {!request ? (
          <p className={style.error} role="alert">
            {i18n.t("common:oauth.noRequest")}
          </p>
        ) : null}
        {info ? (
          <>
            <p className={style.muted}>
              <UserTextTrans i18n={i18n} ns="common" i18nKey="oauth.wants" values={{ app: info.clientName }} components={{ a: <span className={style.app} /> }} />
            </p>
            <div>
              <p className={style.muted}>{i18n.t("common:oauth.returnsTo")}</p>
              <div className={style.host}>{info.redirectHost}</div>
            </div>
            {info.loopbackOnly ? (
              <p className={style.warn} role="note">
                {i18n.t("common:oauth.loopback")}
              </p>
            ) : null}
            {choices.length > 1 ? (
              <label className={style.muted}>
                {i18n.t("common:oauth.pickSeason")}{" "}
                <select value={season} onChange={(e) => setPicked(e.target.value)} disabled={busy}>
                  {choices.map((one) => (
                    <option key={one.season} value={one.season}>
                      {one.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <p className={style.muted}>
              {i18n.t("common:oauth.scope", { who: `${currentUser.userName}${seasonLabel ? ` · ${seasonLabel}` : ""}` })}
            </p>
            {info.tools.length ? (
              <ul className={style.tools} aria-label={i18n.t("common:oauth.toolsAria")}>
                {info.tools.map((tool) => (
                  <li key={tool.name}>{alterToolLabel(tool.name, tool.label)}</li>
                ))}
              </ul>
            ) : null}
            {!info.mcpEnabled ? (
              <p className={style.warn} role="note">
                {i18n.t("common:oauth.disabled")}
              </p>
            ) : null}
          </>
        ) : null}
        {error ? (
          <p className={style.error} role="alert">
            {error}
          </p>
        ) : null}
        {request ? (
          <div className={style.actions}>
            <button type="button" onClick={() => void decide(false)} disabled={busy || !info}>
              {i18n.t("common:oauth.deny")}
            </button>
            <button
              type="button"
              className={style.allow}
              onClick={() => void decide(true)}
              disabled={busy || !info?.mcpEnabled || !season}
            >
              {i18n.t("common:oauth.allow")}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
};

export default OAuthConsent;
