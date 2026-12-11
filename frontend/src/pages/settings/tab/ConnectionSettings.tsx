/**
 * 외부 연결: 사용자 본인 구글 캘린더와 구글 드라이브를 Alter에 연결한다.
 * - 캘린더: Alter가 일정을 읽고, 확인 카드를 누르면 일정을 넣는다.
 * - 드라이브: 사용자가 파일 고르기 창에서 고른 파일만 Alter가 읽는다.
 * 토큰은 서버에 암호화해 두고, 화면에는 파일 고르기 창을 열 때만 짧은 토큰이 온다. 학원 소유자가 켜야 쓸 수 있다.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TGoogleCalendarConnection, TGoogleDriveConnection } from "types/alterConnections";
import { connectionDetail, driveFileKind, takeGoogleReturn } from "./connectionSettingsModel";
import { pickGoogleDriveFiles } from "./googleDrivePicker";
import { particle } from "utils/koParticle";

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

/** 연결 상태 표. 상태를 아직 못 읽었으면 아무것도 보이지 않는다. */
const ConnectionBadge = ({ connected, known }: { connected: boolean; known: boolean }) =>
  known ? (
    <span className={`${style.alter_badge} ${connected ? style.alter_badge_on : style.alter_badge_off}`}>
      {connected ? "연결됨" : "연결 안 됨"}
    </span>
  ) : null;

const ConnectionSettings = () => {
  const { currentRegistration } = useAuth();
  const { AlterConnectionAPI } = useAPIv2();
  const [searchParams, setSearchParams] = useSearchParams();
  const [google, setGoogle] = useState<TGoogleCalendarConnection | null>(null);
  const [drive, setDrive] = useState<TGoogleDriveConnection | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isStudent = currentRegistration?.role === "student";

  const load = async () => {
    const data = await AlterConnectionAPI.RAlterConnections();
    setGoogle(data.google);
    setDrive(data.googleDrive || null);
  };

  useEffect(() => {
    // 구글에서 돌아온 결과는 보여 주고 주소에서 지운다. 지운 뒤 화면이 다시 그려져도 문구는 남는다.
    const returned = searchParams.get("google");
    const back = takeGoogleReturn(returned, searchParams.get("service"));
    if (back?.kind === "notice") setNotice(back.text);
    else if (back) setError(back.text);
    if (returned) setSearchParams({ tab: "connections" }, { replace: true });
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

  const connectDrive = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { url } = await AlterConnectionAPI.CGoogleDriveConnectStart();
      window.location.assign(url);
    } catch (err) {
      setError(errorMessage(err, "연결을 시작하지 못했습니다."));
      setBusy(false);
    }
  };

  const disconnectDrive = async () => {
    if (!window.confirm("구글 드라이브 연결을 끊을까요? 고른 파일 목록도 지우고, Alter가 더 이상 드라이브 파일을 읽지 않습니다.")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await AlterConnectionAPI.DGoogleDriveConnection();
      setNotice("구글 드라이브 연결을 끊었습니다.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "연결을 끊지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const pickFiles = async () => {
    if (!drive) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const room = Math.max(0, drive.fileLimit - drive.files.length);
      if (room === 0) {
        setError(`고른 파일은 ${drive.fileLimit}개까지 둘 수 있습니다. 쓰지 않는 파일을 빼고 다시 골라 주세요.`);
        return;
      }
      const session = await AlterConnectionAPI.CGoogleDrivePicker();
      const ids = await pickGoogleDriveFiles(session, room);
      if (!ids.length) return;
      const out = await AlterConnectionAPI.CGoogleDriveFiles({ fileIds: ids });
      setDrive({ ...drive, files: out.files });
      setNotice(
        out.skipped
          ? `파일 ${out.added}개를 더했습니다. ${out.skipped}개는 열 수 없어 빼었습니다.`
          : `파일 ${out.added}개를 더했습니다.`,
      );
    } catch (err) {
      setError(errorMessage(err, "파일을 고르지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const removeFile = async (fileId: string, name: string) => {
    if (!drive || !window.confirm(`「${name}」${particle(name, "을/를")} 목록에서 뺄까요? Alter가 이 파일을 더 이상 읽지 않습니다.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const out = await AlterConnectionAPI.DGoogleDriveFile({ fileId });
      setDrive({ ...drive, files: out.files });
    } catch (err) {
      setError(errorMessage(err, "파일을 빼지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>구글 연결은 선생님과 학교 관리자만 쓸 수 있습니다.</p>
      </div>
    );
  }

  const canConnect = !!google?.enabled && !!google?.configured;
  const canConnectDrive = !!drive?.enabled && !!drive?.configured;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        내 구글 캘린더와 구글 드라이브를 Alter에 연결할 수 있습니다. 연결 정보는 서버에 암호화해 두며,
        언제든 여기서 끊거나 구글 계정 설정에서 권한을 거둘 수 있습니다.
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
        <div className={style.alter_item_head}>
          <span className={style.alter_service_icon} aria-hidden>
            <Svg type="eventCalendar" width="20px" height="20px" />
          </span>
          <strong className={style.alter_item_title}>구글 캘린더</strong>
          <ConnectionBadge connected={!!google?.connected} known={!!google} />
        </div>
        <p className={style.routine_help}>
          Alter가 구글 일정을 함께 보고 답하고, 확인 카드를 누르면 구글 캘린더에 일정을 넣습니다. 다른
          사람을 초대하거나 일정을 지우지는 않습니다.
        </p>
        {google && !google.enabled ? (
          <p className={style.alter_note} role="note">
            이 학원은 구글 캘린더 연결이 꺼져 있습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.
          </p>
        ) : null}
        {google && google.enabled && !google.configured ? (
          <p className={style.alter_note} role="note">
            이 서버에는 구글 연결 설정이 없습니다. 운영자에게 문의해 주세요.
          </p>
        ) : null}
        {google?.connected ? (
          <p className={style.alter_meta}>{connectionDetail(google)}</p>
        ) : null}
        <div className={style.routine_actions}>
          {google?.connected ? (
            <button
              type="button"
              className={style.btn_danger}
              onClick={() => void disconnect()}
              disabled={busy}
            >
              연결 끊기
            </button>
          ) : (
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void connect()}
              disabled={busy || !canConnect}
            >
              구글 캘린더 연결
            </button>
          )}
        </div>
      </div>

      <div className={style.routine_card} aria-label="구글 드라이브">
        <div className={style.alter_item_head}>
          <span className={style.alter_service_icon} aria-hidden>
            <Svg type="file" width="20px" height="20px" />
          </span>
          <strong className={style.alter_item_title}>구글 드라이브</strong>
          <ConnectionBadge connected={!!drive?.connected} known={!!drive} />
        </div>
        <p className={style.routine_help}>
          「파일 고르기」로 고른 파일만 Alter가 읽습니다(최대 {drive?.fileLimit ?? 20}개). 드라이브 전체를
          보거나, 파일을 고치거나 지우거나 공유하지 않습니다. 구글 문서·시트·프레젠테이션과 텍스트 파일을 읽을 수
          있습니다.
        </p>
        {drive && !drive.enabled ? (
          <p className={style.alter_note} role="note">
            이 학원은 구글 드라이브 연결이 꺼져 있습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.
          </p>
        ) : null}
        {drive && drive.enabled && !drive.configured ? (
          <p className={style.alter_note} role="note">
            이 서버에는 구글 드라이브 연결 설정이 없습니다. 운영자에게 문의해 주세요.
          </p>
        ) : null}
        {drive?.connected ? (
          <p className={style.alter_meta}>{connectionDetail(drive)}</p>
        ) : null}
        {drive?.connected ? (
          drive.files.length ? (
            <ul className={style.alter_files} aria-label="고른 파일">
              {drive.files.map((file) => (
                <li key={file.fileId}>
                  <span className={style.alter_file_name}>{file.name || file.fileId}</span>
                  <span className={style.alter_meta}>
                    {driveFileKind(file.mimeType)}
                    {file.readable ? "" : " · Alter가 읽지 못하는 형식"}
                  </span>
                  <button
                    type="button"
                    className={`${style.btn_text} ${style.btn_danger}`}
                    onClick={() => void removeFile(file.fileId, file.name || file.fileId)}
                    disabled={busy}
                    aria-label={`${file.name || file.fileId} 빼기`}
                  >
                    빼기
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={style.alter_empty}>아직 고른 파일이 없습니다.</p>
          )
        ) : null}
        <div className={style.routine_actions}>
          {drive?.connected ? (
            <>
              <button
                type="button"
                className={style.btn_primary}
                onClick={() => void pickFiles()}
                disabled={busy || !drive.enabled}
              >
                파일 고르기
              </button>
              <button
                type="button"
                className={style.btn_danger}
                onClick={() => void disconnectDrive()}
                disabled={busy}
              >
                연결 끊기
              </button>
            </>
          ) : (
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void connectDrive()}
              disabled={busy || !canConnectDrive}
            >
              구글 드라이브 연결
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConnectionSettings;
