/**
 * 외부 AI 연결(MCP): 외부 AI 앱이 내 할 일·일정·수업 같은 Altsis 업무를 읽게 한다.
 * 앱에서 Altsis 로그인으로 연결(OAuthAppsSection)하거나, 개인 접근 토큰을 만들어 넣는다.
 * 토큰 원문은 만들 때 한 번만 보여 준다. 학원 소유자가 켜야 쓸 수 있다.
 */
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TAlterAccessToken } from "types/alterAccessTokens";
import OAuthAppsSection from "./OAuthAppsSection";
import InboxSection from "./InboxSection";
import {
  claudeCodeCommand,
  mcpEndpoint,
  tokenMeta,
  tokenStatus,
} from "./mcpSettingsModel";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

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
      setError(errorMessage(err, "토큰을 불러오지 못했습니다.")),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  const create = async () => {
    if (!seasonId) {
      setError("위에서 학기를 고른 뒤 만들어 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { token, item } = await AlterAccessTokenAPI.CAlterAccessToken({
        data: { season: seasonId, name: name.trim() || "MCP 연결" },
      });
      setCreated({ id: item._id, token, name: item.name });
      setName("");
      await load();
    } catch (err) {
      setError(errorMessage(err, "토큰을 만들지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token: TAlterAccessToken) => {
    if (
      !window.confirm(
        `'${token.name}' 토큰을 끌까요? 이 토큰을 쓰는 앱은 더 이상 조회할 수 없습니다.`,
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
      setNotice("토큰을 껐습니다.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "토큰을 끄지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("복사했습니다.");
    } catch {
      setNotice("복사하지 못했습니다. 직접 선택해 복사해 주세요.");
    }
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>
          AI 앱 연결은 선생님과 학교 관리자만 쓸 수 있습니다.
        </p>
      </div>
    );
  }

  const live = tokens.filter((token) => token.active).length;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        Claude 같은 외부 AI 앱이 MCP로 내 Altsis 업무를 읽게 합니다. 토큰은 만든
        사람의 권한과 지금 학기로만 조회하고, 저장·제출은 하지 않습니다. 학생
        기록·평가·명단은 내보내지 않지만, 일정·보드·양식 제목처럼 직접 적은 글은
        그대로 갑니다. 토큰은 비밀번호처럼 다루고, 쓰지 않으면 꺼 주세요.
      </p>
      {loaded && !enabled ? (
        <p className={style.alter_note} role="note">
          이 학원은 외부 AI 연결이 꺼져 있습니다. 학원 소유자가 AI 설정에서 켤
          수 있습니다.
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
          aria-label="새 토큰"
        >
          <div className={style.container_subtitle}>
            「{created.name}」 토큰
          </div>
          <p className={style.routine_help}>
            지금 한 번만 보입니다. 이 창을 벗어나면 다시 볼 수 없으니 바로 앱에
            넣어 주세요.
          </p>
          <code className={style.mcp_code}>{created.token}</code>
          <div className={style.routine_actions}>
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void copy(created.token)}
            >
              토큰 복사
            </button>
            <button
              type="button"
              onClick={() =>
                void copy(claudeCodeCommand(endpoint, created.token))
              }
            >
              Claude Code 명령 복사
            </button>
            <button type="button" onClick={() => setCreated(null)}>
              닫기
            </button>
          </div>
        </div>
      ) : null}

      <OAuthAppsSection endpoint={endpoint} />

      <InboxSection />

      <div className={style.routine_card}>
        <div className={style.container_subtitle}>토큰으로 연결</div>
        <p className={style.routine_help}>MCP 서버 주소 (Streamable HTTP)</p>
        <code className={style.mcp_code}>{endpoint}</code>
        <p className={style.routine_help}>
          머리글 <code>Authorization: Bearer 토큰</code>을 함께 보냅니다.
        </p>
        {tools.length ? (
          <>
            <p className={style.routine_help}>읽는 도구</p>
            <ul className={style.alter_chips} aria-label="읽는 도구">
              {tools.map((tool) => (
                <li key={tool.name}>{tool.label}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      <div className={style.routine_card}>
        <div className={style.container_subtitle}>새 토큰</div>
        <label className={style.routine_label}>
          이름
          <input
            value={name}
            maxLength={limits.name}
            onChange={(e) => setName(e.target.value)}
            placeholder="내 노트북 Claude"
          />
        </label>
        <div className={style.routine_actions}>
          <button
            type="button"
            className={style.btn_primary}
            onClick={() => void create()}
            disabled={busy || !enabled || !seasonId}
          >
            토큰 만들기
          </button>
        </div>
        <p className={style.routine_help}>
          한 사람당 {limits.perUser}개까지 켜 둘 수 있고, {limits.days}일 뒤
          만료됩니다.
        </p>
      </div>

      <div className={style.alter_list_head}>
        <span className={style.alter_list_title}>내 토큰</span>
        <span className={style.alter_count}>
          {live}/{limits.perUser}
        </span>
      </div>
      {loaded && tokens.length === 0 ? (
        <p className={style.alter_empty}>아직 만든 토큰이 없습니다.</p>
      ) : null}
      <ul className={style.memory_list} aria-label="외부 AI 연결 토큰">
        {tokens.map((token) => (
          <li
            key={token._id}
            className={`${style.routine_card} ${style.alter_item} ${
              tokenStatus(token) === "사용 중" ? "" : style.alter_item_off
            }`}
          >
            <div className={style.alter_item_head}>
              <strong className={style.alter_item_title}>{token.name}</strong>
              <span
                className={`${style.alter_badge} ${
                  tokenStatus(token) === "사용 중"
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
                  aria-label={`끄기: ${token.name}`}
                >
                  끄기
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
