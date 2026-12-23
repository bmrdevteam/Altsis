/**
 * 설정 「AI 앱 연결」의 연결된 앱: Claude·ChatGPT 같은 앱에서 Altsis 로그인으로 연결한 목록과 끊기.
 * 토큰은 화면에 오지 않는다. 끊으면 그 앱의 접근·리프레시 토큰이 함께 끊긴다.
 */
import i18n from "i18n";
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
    load().catch((err) => setMessage(errorMessage(err, i18n.t("settings:oauth.loadFailed"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disconnect = async (app: TAlterOAuthApp) => {
    if (!window.confirm(i18n.t("settings:oauth.confirmOff", { name: app.name }))) return;
    setBusy(true);
    setMessage("");
    try {
      await DOAuthApp(app._id);
      setMessage(i18n.t("settings:oauth.off"));
      await load();
    } catch (err) {
      setMessage(errorMessage(err, i18n.t("settings:conn.disconnectFailed")));
    } finally {
      setBusy(false);
    }
  };

  const live = apps.filter((app) => app.active).length;

  return (
    <section aria-label={i18n.t("settings:oauth.apps")}>
      <div className={style.routine_card}>
        <div className={style.container_subtitle}>{i18n.t("settings:oauth.byLogin")}</div>
        <p className={style.routine_help}>
          {i18n.t("settings:oauth.help", { days: limits.grantDays })}
        </p>
        <code className={style.mcp_code}>{endpoint}</code>
      </div>
      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>{i18n.t("settings:oauth.apps")}</span>
        <span className={style.alter_count}>
          {live}/{limits.perUser}
        </span>
      </div>
      {message ? (
        <p className={style.routine_notice} role="status">
          {message}
        </p>
      ) : null}
      {loaded && apps.length === 0 ? <p className={style.alter_empty}>{i18n.t("settings:oauth.empty")}</p> : null}
      <ul className={style.memory_list} aria-label={i18n.t("settings:oauth.listAria")}>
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
                  aria-label={i18n.t("settings:oauth.offAria", { name: app.name })}
                >
                  {i18n.t("settings:oauth.offBtn")}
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
