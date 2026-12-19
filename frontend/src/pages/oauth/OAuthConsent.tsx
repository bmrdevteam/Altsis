/**
 * 외부 AI 앱(Claude·ChatGPT 등) 연결 동의. 앱이 /api/oauth/authorize로 보낸 사람을 서버가 여기로 넘긴다.
 * 허용하면 그 앱이 내 권한과 고른 학교·학기로 Altsis 도구를 쓴다(쓰기는 초안만, 저장은 Altsis에서 확인).
 * 토큰은 이 화면을 지나지 않는다.
 */
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import useOAuthAppsAPI from "hooks/useOAuthAppsAPI";
import style from "style/pages/oauth/consent.module.scss";
import { TOAuthConsentInfo } from "types/alterOAuthApps";
import { forgetConsent, rememberConsent } from "./pendingConsent";
import { consentSeasons } from "./consentSeasons";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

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
      .catch((err) => setError(errorMessage(err, "연결 요청을 읽지 못했습니다.")));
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
      setError(errorMessage(err, "연결하지 못했습니다."));
      setBusy(false);
    }
  };

  return (
    <main className={style.page}>
      <section className={style.card} aria-label="AI 앱 연결 동의">
        <h1 className={style.title}>AI 앱 연결</h1>
        {!request ? (
          <p className={style.error} role="alert">
            연결 요청이 없습니다. 앱에서 연결을 처음부터 다시 시작해 주세요.
          </p>
        ) : null}
        {info ? (
          <>
            <p className={style.muted}>
              <span className={style.app}>{info.clientName}</span> 앱이 내 Altsis
              업무를 읽으려고 합니다.
            </p>
            <div>
              <p className={style.muted}>허용하면 이곳으로 돌아갑니다</p>
              <div className={style.host}>{info.redirectHost}</div>
            </div>
            {info.loopbackOnly ? (
              <p className={style.warn} role="note">
                이 컴퓨터에서 실행되는 앱(Claude Code 같은)입니다. 내가 방금 시작한 연결이
                아니면 거절해 주세요.
              </p>
            ) : null}
            {choices.length > 1 ? (
              <label className={style.muted}>
                연결할 학교·학기{" "}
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
              {currentUser.userName}
              {seasonLabel ? ` · ${seasonLabel}` : ""}의 권한으로 읽습니다. 보드 글·활동은 초안만
              만들고 Altsis에서 확인을 눌러야 저장됩니다. 학생 기록·평가·명단은 내보내지 않습니다.
              설정 「AI 앱 연결」에서 언제든 끊을 수 있습니다.
            </p>
            {info.tools.length ? (
              <ul className={style.tools} aria-label="읽는 도구">
                {info.tools.map((tool) => (
                  <li key={tool.name}>{tool.label}</li>
                ))}
              </ul>
            ) : null}
            {!info.mcpEnabled ? (
              <p className={style.warn} role="note">
                이 학원은 외부 AI 연결이 꺼져 있습니다. 학원 소유자가 AI 설정에서 켜야 허용할 수
                있습니다.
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
              거절
            </button>
            <button
              type="button"
              className={style.allow}
              onClick={() => void decide(true)}
              disabled={busy || !info?.mcpEnabled || !season}
            >
              허용
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
};

export default OAuthConsent;
