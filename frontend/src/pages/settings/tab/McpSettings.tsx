/**
 * 외부 AI 연결(MCP): 외부 AI 앱이 내 할 일·일정·수업 같은 Altsis 업무를 읽게 한다.
 * 앱에서 Altsis 로그인으로 연결(OAuthAppsSection)하거나, 개인 접근 토큰을 만들어 넣는다.
 * 토큰 원문은 만들 때 한 번만 보여 준다. 학원 소유자가 켜야 쓸 수 있다.
 */
import { messageFromResponseOrError } from "hooks/_message";
import { Trans } from "react-i18next";
import i18n from "i18n";
import { alterToolLabel } from "utils/alterToolLabel";
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TAlterAccessToken } from "types/alterAccessTokens";
import OAuthAppsSection from "./OAuthAppsSection";
import {
  claudeCodeCommand,
  mcpEndpoint,
  tokenMeta,
  tokenState,
  tokenStatus,
} from "./mcpSettingsModel";

const errorMessage = messageFromResponseOrError;

const McpSettings = () => {
  const { currentRegistration, currentSeason } = useAuth();
  const { AlterAccessTokenAPI } = useAPIv2();
  const seasonId = currentSeason?._id || "";
  const [tokens, setTokens] = useState<TAlterAccessToken[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [tools, setTools] = useState<{ name: string; label: string }[]>([]);
  const [limits, setLimits] = useState({ perUser: 5, name: 40, days: 90 });
  const [name, setName] = useState("");
  const [created, setCreated] = useState<{
    id: string;
    token: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const isStudent = currentRegistration?.role === "student";
  const endpoint = mcpEndpoint(process.env.REACT_APP_SERVER_URL);

  const load = async () => {
    const data = await AlterAccessTokenAPI.RAlterAccessTokens();
    setTokens(data.tokens || []);
    setEnabled(!!data.mcpEnabled);
    setTools(data.tools || []);
    if (data.limits) setLimits(data.limits);
    setLoaded(true);
  };

  useEffect(() => {
    if (isStudent) return;
    load().catch((err) =>
      setError(errorMessage(err, i18n.t("settings:mcp.loadFailed"))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  const create = async () => {
    if (!seasonId) {
      setError(i18n.t("settings:mcp.pickSeason"));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { token, item } = await AlterAccessTokenAPI.CAlterAccessToken({
        data: { season: seasonId, name: name.trim() || i18n.t("settings:mcp.defaultName") },
      });
      setCreated({ id: item._id, token, name: item.name });
      setName("");
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:mcp.createFailed")));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token: TAlterAccessToken) => {
    if (
      !window.confirm(
        i18n.t("settings:mcp.revokeConfirm", { name: token.name }),
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await AlterAccessTokenAPI.DAlterAccessToken({
        params: { id: token._id },
      });
      // 방금 만든 토큰을 껐으면 원문을 보여 주던 상자도 닫는다. 꺼진 토큰을 앱에 넣게 두지 않는다.
      if (created?.id === token._id) setCreated(null);
      setNotice(i18n.t("settings:mcp.revoked"));
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:mcp.revokeFailed")));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(i18n.t("settings:mcp.copied"));
    } catch {
      setNotice(i18n.t("settings:mcp.copyFailed"));
    }
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>
          {i18n.t("settings:mcp.teachersOnly")}
        </p>
      </div>
    );
  }

  const live = tokens.filter((token) => token.active).length;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        {i18n.t("settings:mcp.intro")}
      </p>
      {loaded && !enabled ? (
        <p className={style.alter_note} role="note">
          {i18n.t("settings:mcp.disabled")}
        </p>
      ) : null}
      {error ? (
        <p className={style.routine_error} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={style.routine_notice} role="status">
          {notice}
        </p>
      ) : null}

      {created ? (
        <div
          className={`${style.routine_card} ${style.alter_card_highlight}`}
          aria-label={i18n.t("settings:mcp.newToken")}
        >
          <div className={style.container_subtitle}>
            {i18n.t("settings:mcp.createdTitle", { name: created.name })}
          </div>
          <p className={style.routine_help}>
            {i18n.t("settings:mcp.createdHelp")}
          </p>
          <code className={style.mcp_code}>{created.token}</code>
          <div className={style.routine_actions}>
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void copy(created.token)}
            >
              {i18n.t("settings:mcp.copyToken")}
            </button>
            <button
              type="button"
              onClick={() =>
                void copy(claudeCodeCommand(endpoint, created.token))
              }
            >
              {i18n.t("settings:mcp.copyCommand")}
            </button>
            <button type="button" onClick={() => setCreated(null)}>
              {i18n.t("settings:mcp.close")}
            </button>
          </div>
        </div>
      ) : null}

      <OAuthAppsSection endpoint={endpoint} />

      <div className={style.routine_card}>
        <div className={style.container_subtitle}>{i18n.t("settings:mcp.byToken")}</div>
        <p className={style.routine_help}>{i18n.t("settings:mcp.endpoint")}</p>
        <code className={style.mcp_code}>{endpoint}</code>
        <p className={style.routine_help}>
          <Trans i18n={i18n} ns="settings" i18nKey="mcp.header" components={{ code: <code /> }} />
        </p>
        {tools.length ? (
          <>
            <p className={style.routine_help}>{i18n.t("settings:mcp.tools")}</p>
            <ul className={style.alter_chips} aria-label={i18n.t("settings:mcp.tools")}>
              {tools.map((tool) => (
                <li key={tool.name}>{alterToolLabel(tool.name, tool.label)}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      <div className={style.routine_card}>
        <div className={style.container_subtitle}>{i18n.t("settings:mcp.newToken")}</div>
        <label className={style.routine_label}>
          {i18n.t("settings:mcp.name")}
          <input
            value={name}
            maxLength={limits.name}
            onChange={(e) => setName(e.target.value)}
            placeholder={i18n.t("settings:mcp.namePlaceholder")}
          />
        </label>
        <div className={style.routine_actions}>
          <button
            type="button"
            className={style.btn_primary}
            onClick={() => void create()}
            disabled={busy || !enabled || !seasonId}
          >
            {i18n.t("settings:mcp.create")}
          </button>
        </div>
        <p className={style.routine_help}>
          {i18n.t("settings:mcp.limits", { perUser: limits.perUser, days: limits.days })}
        </p>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>{i18n.t("settings:mcp.mine")}</span>
        <span className={style.alter_count}>
          {live}/{limits.perUser}
        </span>
      </div>
      {loaded && tokens.length === 0 ? (
        <p className={style.alter_empty}>{i18n.t("settings:mcp.empty")}</p>
      ) : null}
      <ul className={style.memory_list} aria-label={i18n.t("settings:mcp.listAria")}>
        {tokens.map((token) => (
          <li
            key={token._id}
            className={`${style.routine_card} ${style.alter_item} ${
              tokenState(token) === "active" ? "" : style.alter_item_off
            }`}
          >
            <div className={style.alter_item_head}>
              <strong className={style.alter_item_title}>{token.name}</strong>
              <span
                className={`${style.alter_badge} ${
                  tokenState(token) === "active"
                    ? style.alter_badge_on
                    : style.alter_badge_off
                }`}
              >
                {tokenStatus(token)}
              </span>
            </div>
            <p className={style.alter_meta}>{tokenMeta(token)}</p>
            {token.active ? (
              <div className={style.routine_actions}>
                <button
                  type="button"
                  className={style.btn_danger}
                  onClick={() => void revoke(token)}
                  disabled={busy}
                  aria-label={i18n.t("settings:mcp.revokeAria", { name: token.name })}
                >
                  {i18n.t("settings:mcp.revoke")}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default McpSettings;
