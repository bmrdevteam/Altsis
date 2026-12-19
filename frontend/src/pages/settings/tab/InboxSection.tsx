/**
 * 요청함: Alter가 맡긴 문서·활동 초안을 내 개인 AI(피클·그록봇·제미나이 앱)가 요청 한 건 페이지에서 읽고 돌려준다.
 * 학원 소유자가 「요청함」과 「외부 AI 연결」을 켜야 하고, 선생님마다 여기서 따로 켠다.
 * 알리는 길: 이 목록의 「요청 페이지」(Altsis에 로그인해 쓰는 피클), 웹훅(그록봇 루틴), 메일(제미나이 앱처럼 메일을 지켜보는 앱).
 * MCP가 되는 앱(Claude 등)은 같은 요청을 MCP 도구로도 가져간다.
 */
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useInboxAPI from "hooks/useInboxAPI";
import { INBOX_STATUS_LABEL, TInboxOverview } from "types/alterInbox";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const WAKE_LABEL: Record<string, string> = {
  sent: "보냄",
  failed: "보내지 못함",
  gone: "웹훅이 사라짐",
  none: "웹훅 없음",
};

const InboxSection = () => {
  const { currentSeason } = useAuth();
  const { RInbox, UInboxSetting, CCancelInbox } = useInboxAPI();
  const seasonId = currentSeason?._id || "";
  const [data, setData] = useState<TInboxOverview | null>(null);
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const next = await RInbox(seasonId);
    // 예전 서버처럼 요청함을 모르면 이 칸을 그리지 않는다.
    if (!next?.setting) return;
    setData({ ...next, requests: next.requests || [] });
    setUrl(next.setting.webhookUrl || "");
  };

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err, "요청함을 불러오지 못했습니다.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonId]);

  const save = async (patch: Parameters<typeof UInboxSetting>[0], done: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await UInboxSetting(patch);
      setKey("");
      await load();
      setNotice(done);
    } catch (err) {
      setError(errorMessage(err, "저장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    setBusy(true);
    setError("");
    try {
      await CCancelInbox(id);
      await load();
    } catch (err) {
      setError(errorMessage(err, "거두지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return error ? (
      <p className={style.routine_error} role="alert">
        {error}
      </p>
    ) : null;
  }
  const { setting } = data;

  return (
    <div className={style.routine_card}>
      <div className={style.container_subtitle}>요청함 (개인 AI에 초안 맡기기)</div>
      <p className={style.routine_help}>
        Alter가 만든 문서·활동 초안 아래 「내 AI에 맡기기」를 누르면, 학생 이름을 가린 요청 글을
        미리 보고 요청함에 넣습니다. 요청마다 로그인 없이 여는 요청 페이지가 생기고, 개인 AI나
        선생님이 그 페이지에서 초안을 돌려주면 원래 대화에 초안 카드로 놓입니다. 확인을 눌러야
        저장됩니다. 학생 정보를 읽은 일은 맡기지 않습니다.
      </p>
      {!data.academyOn ? (
        <p className={style.alter_note} role="note">
          학원 소유자가 「요청함」과 「외부 AI 연결 (MCP)」을 켜야 쓸 수 있습니다.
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
      <label className={style.routine_label}>
        <input
          type="checkbox"
          checked={setting.enabled}
          disabled={busy || !data.academyOn}
          onChange={(e) =>
            void save(
              { enabled: e.target.checked },
              e.target.checked ? "요청함을 켰습니다." : "요청함을 껐습니다.",
            )
          }
        />
        내 요청함 켜기
      </label>
      <label className={style.routine_label}>
        <input
          type="checkbox"
          checked={setting.emailNotify}
          disabled={busy || !data.academyOn}
          onChange={(e) =>
            void save(
              { emailNotify: e.target.checked },
              e.target.checked ? "새 요청을 메일로 알립니다." : "메일 알림을 껐습니다.",
            )
          }
        />
        새 요청을 내 메일로 알리기 (요청 글과 요청 페이지 주소가 갑니다)
      </label>
      {setting.emailNotify && !data.mailOn ? (
        <p className={style.alter_note} role="note">
          학원 메일 알림이 꺼져 있어 지금은 메일이 나가지 않습니다.
        </p>
      ) : null}
      <p className={style.routine_help}>
        피클처럼 Altsis에 로그인해 쓰는 앱은 이 목록의 「요청 페이지」를 열면 됩니다. 요청함 version{" "}
        {setting.version}.
      </p>

      <p className={style.routine_help}>새 요청 알림 웹훅 (그록봇 루틴 웹훅 등, 선택)</p>
      <label className={style.routine_label}>
        웹훅 주소 (https)
        <input
          type="url"
          value={url}
          placeholder="https://"
          onChange={(e) => setUrl(e.target.value)}
          disabled={busy}
        />
      </label>
      <label className={style.routine_label}>
        웹훅 키 {setting.hasWebhookKey ? "(저장됨, 바꿀 때만 입력)" : "(Bearer)"}
        <input
          type="password"
          value={key}
          autoComplete="off"
          onChange={(e) => setKey(e.target.value)}
          disabled={busy}
        />
      </label>
      <div className={style.routine_actions}>
        <button
          type="button"
          className={style.btn_primary}
          disabled={busy}
          onClick={() => void save({ webhookUrl: url, webhookKey: key }, "웹훅을 저장했습니다.")}
        >
          웹훅 저장
        </button>
        {setting.webhookUrl ? (
          <button
            type="button"
            className={style.btn_danger}
            disabled={busy}
            onClick={() => void save({ clearWebhook: true }, "웹훅을 지웠습니다.")}
          >
            웹훅 지우기
          </button>
        ) : null}
      </div>
      <p className={style.routine_help}>
        알림에는 요청 id·종류·요청 페이지 주소가 실립니다. 앱이 그 주소를 열어 요청 글을 읽고 초안을 돌려줍니다.
        {setting.lastWake
          ? ` 마지막 알림: ${WAKE_LABEL[setting.lastWake.status] || setting.lastWake.status}.`
          : ""}
      </p>

      {data.requests.length ? (
        <ul className={style.memory_list} aria-label="맡긴 요청">
          {data.requests.map((row) => (
            <li key={row.id} className={`${style.routine_card} ${style.alter_item}`}>
              <div className={style.alter_item_head}>
                <strong className={style.alter_item_title}>
                  {row.kindLabel} · {row.title || "제목 없음"}
                </strong>
                <span className={style.alter_badge}>{INBOX_STATUS_LABEL[row.status] || row.status}</span>
              </div>
              {row.takenBy || row.reason ? (
                <p className={style.alter_meta}>
                  {row.takenBy ? `${row.takenBy}` : ""}
                  {row.takenBy && row.reason ? " · " : ""}
                  {row.reason || ""}
                </p>
              ) : null}
              {row.status === "waiting" || row.status === "taken" ? (
                <div className={style.routine_actions}>
                  {row.pagePath ? (
                    <a className={style.btn_primary} href={row.pagePath} target="_blank" rel="noreferrer">
                      요청 페이지
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className={style.btn_danger}
                    disabled={busy}
                    onClick={() => void cancel(row.id)}
                  >
                    거두기
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export default InboxSection;
