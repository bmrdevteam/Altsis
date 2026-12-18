/**
 * 설정 「AI 앱 연결」의 연결된 앱: Claude·ChatGPT 같은 앱에서 Altsis 로그인으로 연결한 목록과 끊기.
 * 토큰은 화면에 오지 않는다. 끊으면 그 앱의 접근·리프레시 토큰이 함께 끊긴다.
 */
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import useOAuthAppsAPI from "hooks/useOAuthAppsAPI";
import { TAlterOAuthApp } from "types/alterOAuthApps";
import { oauthAppMeta, oauthAppStatus } from "./mcpSettingsModel";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const OAuthAppsSection = ({ endpoint }: { endpoint: string }) => {
  const { ROAuthApps, DOAuthApp } = useOAuthAppsAPI();
  const [apps, setApps] = useState<TAlterOAuthApp[]>([]);
  const [limits, setLimits] = useState({ perUser: 10, grantDays: 90 });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = async () => {
    const data = await ROAuthApps();
    setApps(data.apps);
    if (data.limits) setLimits(data.limits);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch((err) => setMessage(errorMessage(err, "연결된 앱을 불러오지 못했습니다.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disconnect = async (app: TAlterOAuthApp) => {
    if (!window.confirm(`'${app.name}' 연결을 끊을까요? 그 앱은 다시 로그인해야 쓸 수 있습니다.`)) return;
    setBusy(true);
    setMessage("");
    try {
      await DOAuthApp(app._id);
      setMessage("연결을 끊었습니다.");
      await load();
    } catch (err) {
      setMessage(errorMessage(err, "연결을 끊지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const live = apps.filter((app) => app.active).length;

  return (
    <section aria-label="연결된 앱">
      <div className={style.routine_card}>
        <div className={style.container_subtitle}>앱에서 로그인으로 연결</div>
        <p className={style.routine_help}>
          Claude 앱(커스텀 커넥터)이나 ChatGPT에 아래 주소만 넣으면, 앱이 Altsis 로그인·동의 화면을
          띄웁니다. 토큰을 옮겨 적지 않아도 됩니다. 연결은 {limits.grantDays}일 동안 유지되고, 그 뒤에는
          다시 허용해야 합니다.
        </p>
        <code className={style.mcp_code}>{endpoint}</code>
      </div>
      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>연결된 앱</span>
        <span className={style.alter_count}>
          {live}/{limits.perUser}
        </span>
      </div>
      {message ? (
        <p className={style.routine_notice} role="status">
          {message}
        </p>
      ) : null}
      {loaded && apps.length === 0 ? <p className={style.alter_empty}>아직 연결한 앱이 없습니다.</p> : null}
      <ul className={style.memory_list} aria-label="연결된 AI 앱">
        {apps.map((app) => (
          <li
            key={app._id}
            className={`${style.routine_card} ${style.alter_item} ${app.active ? "" : style.alter_item_off}`}
          >
            <div className={style.alter_item_head}>
              <strong className={style.alter_item_title}>{app.name}</strong>
              <span className={`${style.alter_badge} ${app.active ? style.alter_badge_on : style.alter_badge_off}`}>
                {oauthAppStatus(app)}
              </span>
            </div>
            <p className={style.alter_meta}>{oauthAppMeta(app)}</p>
            {app.active ? (
              <div className={style.routine_actions}>
                <button
                  type="button"
                  className={style.btn_danger}
                  onClick={() => void disconnect(app)}
                  disabled={busy}
                  aria-label={`끊기: ${app.name}`}
                >
                  끊기
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default OAuthAppsSection;
