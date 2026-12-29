/**
 * 외부 연결: 사용자 본인 구글 캘린더와 구글 드라이브를 Alter에 연결한다.
 * - 캘린더: Alter가 일정을 읽고, 확인 카드를 누르면 일정을 넣는다.
 * - 드라이브: 사용자가 파일 고르기 창에서 고른 파일만 Alter가 읽는다.
 * 토큰은 서버에 암호화해 두고, 화면에는 파일 고르기 창을 열 때만 짧은 토큰이 온다. 학원 소유자가 켜야 쓸 수 있다.
 */
import { messageFromResponseOrError } from "hooks/_message";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TGoogleCalendarConnection, TGoogleDriveConnection } from "types/alterConnections";
import { connectionDetail, driveFileKind, takeGoogleReturn } from "./connectionSettingsModel";
import { pickGoogleDriveFiles } from "./googleDrivePicker";
import { finalConsonant } from "utils/koParticle";

const errorMessage = messageFromResponseOrError;

/** 연결 상태 표. 상태를 아직 못 읽었으면 아무것도 보이지 않는다. */
const ConnectionBadge = ({ connected, known }: { connected: boolean; known: boolean }) =>
  known ? (
    <span className={`${style.alter_badge} ${connected ? style.alter_badge_on : style.alter_badge_off}`}>
      {connected ? i18n.t("settings:conn.connected") : i18n.t("settings:conn.notConnected")}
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
    load().catch((err) => setError(errorMessage(err, i18n.t("settings:conn.loadFailed"))));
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
      setError(errorMessage(err, i18n.t("settings:conn.startFailed")));
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm(i18n.t("settings:conn.calendar.confirmOff"))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await AlterConnectionAPI.DGoogleConnection();
      setNotice(i18n.t("settings:conn.calendar.off"));
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:conn.disconnectFailed")));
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
      setError(errorMessage(err, i18n.t("settings:conn.startFailed")));
      setBusy(false);
    }
  };

  const disconnectDrive = async () => {
    if (!window.confirm(i18n.t("settings:conn.drive.confirmOff"))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await AlterConnectionAPI.DGoogleDriveConnection();
      setNotice(i18n.t("settings:conn.drive.off"));
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:conn.disconnectFailed")));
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
        setError(i18n.t(drive.fileLimit === 1 ? "settings:conn.drive.fullOne" : "settings:conn.drive.fullMany", { n: drive.fileLimit }));
        return;
      }
      const session = await AlterConnectionAPI.CGoogleDrivePicker();
      const ids = await pickGoogleDriveFiles(session, room);
      if (!ids.length) return;
      const out = await AlterConnectionAPI.CGoogleDriveFiles({ fileIds: ids });
      setDrive({ ...drive, files: out.files });
      setNotice(
        out.skipped
          ? i18n.t(countKey("settings:conn.drive.addedSkipped", out.added), { added: out.added, skipped: out.skipped })
          : i18n.t(countKey("settings:conn.drive.added", out.added), { added: out.added }),
      );
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:conn.drive.pickFailed")));
    } finally {
      setBusy(false);
    }
  };

  const removeFile = async (fileId: string, name: string) => {
    if (!drive || !window.confirm(i18n.t(finalConsonant(name) ? "settings:conn.drive.removeConfirmEul" : "settings:conn.drive.removeConfirmReul", { name }))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const out = await AlterConnectionAPI.DGoogleDriveFile({ fileId });
      setDrive({ ...drive, files: out.files });
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:conn.drive.removeFailed")));
    } finally {
      setBusy(false);
    }
  };

  if (isStudent) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>{i18n.t("settings:conn.teachersOnly")}</p>
      </div>
    );
  }

  const canConnect = !!google?.enabled && !!google?.configured;
  const canConnectDrive = !!drive?.enabled && !!drive?.configured;

  return (
    <div className={style.settings_container}>
      <p className={style.alter_intro}>
        {i18n.t("settings:conn.intro")}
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

      <div className={style.routine_card} aria-label={i18n.t("settings:conn.calendar.name")}>
        <div className={style.alter_item_head}>
          <span className={style.alter_service_icon} aria-hidden>
            <Svg type="eventCalendar" width="20px" height="20px" />
          </span>
          <strong className={style.alter_item_title}>{i18n.t("settings:conn.calendar.name")}</strong>
          <ConnectionBadge connected={!!google?.connected} known={!!google} />
        </div>
        <p className={style.routine_help}>
          {i18n.t("settings:conn.calendar.help")}
        </p>
        {google && !google.enabled ? (
          <p className={style.alter_note} role="note">
            {i18n.t("settings:conn.calendar.disabled")}
          </p>
        ) : null}
        {google && google.enabled && !google.configured ? (
          <p className={style.alter_note} role="note">
            {i18n.t("settings:conn.calendar.notConfigured")}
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
              {i18n.t("settings:conn.disconnect")}
            </button>
          ) : (
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void connect()}
              disabled={busy || !canConnect}
            >
              {i18n.t("settings:conn.calendar.connect")}
            </button>
          )}
        </div>
      </div>

      <div className={style.routine_card} aria-label={i18n.t("settings:conn.drive.name")}>
        <div className={style.alter_item_head}>
          <span className={style.alter_service_icon} aria-hidden>
            <Svg type="file" width="20px" height="20px" />
          </span>
          <strong className={style.alter_item_title}>{i18n.t("settings:conn.drive.name")}</strong>
          <ConnectionBadge connected={!!drive?.connected} known={!!drive} />
        </div>
        <p className={style.routine_help}>
          {i18n.t("settings:conn.drive.help", { n: drive?.fileLimit ?? 20 })}
        </p>
        {drive && !drive.enabled ? (
          <p className={style.alter_note} role="note">
            {i18n.t("settings:conn.drive.disabled")}
          </p>
        ) : null}
        {drive && drive.enabled && !drive.configured ? (
          <p className={style.alter_note} role="note">
            {i18n.t("settings:conn.drive.notConfigured")}
          </p>
        ) : null}
        {drive?.connected ? (
          <p className={style.alter_meta}>{connectionDetail(drive)}</p>
        ) : null}
        {drive?.connected ? (
          drive.files.length ? (
            <ul className={style.alter_files} aria-label={i18n.t("settings:conn.drive.filesAria")}>
              {drive.files.map((file) => (
                <li key={file.fileId}>
                  <span className={style.alter_file_name}>{file.name || file.fileId}</span>
                  <span className={style.alter_meta}>
                    {driveFileKind(file.mimeType)}
                    {file.readable ? "" : i18n.t("settings:conn.drive.unreadable")}
                  </span>
                  <button
                    type="button"
                    className={`${style.btn_text} ${style.btn_danger}`}
                    onClick={() => void removeFile(file.fileId, file.name || file.fileId)}
                    disabled={busy}
                    aria-label={i18n.t("settings:conn.drive.removeAria", { name: file.name || file.fileId })}
                  >
                    {i18n.t("settings:conn.drive.remove")}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={style.alter_empty}>{i18n.t("settings:conn.drive.empty")}</p>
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
                {i18n.t("settings:conn.drive.pick")}
              </button>
              <button
                type="button"
                className={style.btn_danger}
                onClick={() => void disconnectDrive()}
                disabled={busy}
              >
                {i18n.t("settings:conn.disconnect")}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={style.btn_primary}
              onClick={() => void connectDrive()}
              disabled={busy || !canConnectDrive}
            >
              {i18n.t("settings:conn.drive.connect")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConnectionSettings;
