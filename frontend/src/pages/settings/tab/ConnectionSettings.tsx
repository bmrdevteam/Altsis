/**
 * 외부 연결: 사용자 본인 구글 캘린더를 Alter에 연결한다. Alter가 일정을 읽고, 확인 카드를 누르면 일정을 넣는다.
 * 토큰은 서버에 암호화해 두고 화면에는 오지 않는다. 학원 소유자가 켜야 쓸 수 있다.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TGoogleCalendarConnection } from "types/alterConnections";
import { connectionDetail, googleReturnMessage } from "./connectionSettingsModel";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const ConnectionSettings = () => {
  const { currentRegistration } = useAuth();
  const { AlterConnectionAPI } = useAPIv2();
  const [searchParams, setSearchParams] = useSearchParams();
  const [google, setGoogle] = useState<TGoogleCalendarConnection | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isStudent = currentRegistration?.role === "student";

  const load = async () => {
    const data = await AlterConnectionAPI.RAlterConnections();
    setGoogle(data.google);
  };

  useEffect(() => {
    // 구글에서 돌아온 결과는 한 번 보여 주고 주소에서 지운다.
    const back = googleReturnMessage(searchParams.get("google"));
    if (back) {
      if (back.kind === "notice") setNotice(back.text);
      else setError(back.text);
      setSearchParams({ tab: "connections" }, { replace: true });
    }
    if (isStudent) return;
    load().catch((err) => setError(errorMessage(err, "연결 상태를 불러오지 못했습니다.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  const connect = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { url } = await AlterConnectionAPI.CGoogleConnectStart();
      window.location.assign(url);
    } catch (err) {
      setError(errorMessage(err, "연결을 시작하지 못했습니다."));
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm("구글 캘린더 연결을 끊을까요? Alter가 더 이상 구글 일정을 읽거나 넣지 않습니다.")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await AlterConnectionAPI.DGoogleConnection();
      setNotice("구글 캘린더 연결을 끊었습니다.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "연결을 끊지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <div className={style.container_title}>외부 연결</div>
        <p className={style.routine_help}>외부 연결은 선생님과 학교 관리자만 쓸 수 있습니다.</p>
      </div>
    );
  }

  const canConnect = !!google?.enabled && !!google?.configured;

  return (
    <div className={style.settings_container}>
      <div className={style.container_title}>외부 연결</div>
      <p className={style.routine_help}>
        내 구글 캘린더를 Alter에 연결하면 Alter가 구글 일정을 함께 보고 답하고, 확인 카드를 누르면 구글
        캘린더에 일정을 넣습니다. 다른 사람을 초대하거나 일정을 지우지는 않습니다. 연결 정보는 서버에
        암호화해 두며, 언제든 여기서 끊거나 구글 계정 설정에서 권한을 거둘 수 있습니다.
      </p>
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

      <div className={style.routine_card} aria-label="구글 캘린더">
        <div className={style.container_subtitle}>구글 캘린더</div>
        {google && !google.enabled ? (
          <p className={style.routine_help} role="note">
            이 학원은 구글 캘린더 연결이 꺼져 있습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.
          </p>
        ) : null}
        {google && google.enabled && !google.configured ? (
          <p className={style.routine_help} role="note">
            이 서버에는 구글 연결 설정이 없습니다. 운영자에게 문의해 주세요.
          </p>
        ) : null}
        {google?.connected ? (
          <p className={style.routine_help}>연결됨 · {connectionDetail(google)}</p>
        ) : google ? (
          <p className={style.routine_help}>연결되어 있지 않습니다.</p>
        ) : null}
        <div className={style.routine_actions}>
          {google?.connected ? (
            <button type="button" onClick={() => void disconnect()} disabled={busy}>
              연결 끊기
            </button>
          ) : (
            <button type="button" onClick={() => void connect()} disabled={busy || !canConnect}>
              구글 캘린더 연결
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConnectionSettings;
