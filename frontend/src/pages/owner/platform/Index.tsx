/**
 * @file Owner Platform Settings Page
 *
 * 소유자가 모든 아카데미에 기본으로 제공하는 AI 모델과 메일 서버를 등록한다.
 * - 기본 AI: 자체 키가 없는 아카데미가 이 키로 Alter를 쓴다. 사용량은 아카데미별 CTRL 월 토큰 한도로 관리한다.
 * - Altsis 페이지: 첫 페이지와 도입에 보일 홈페이지를 고른다(PlatformFrontSection).
 * - 기본 메일: 자체 SMTP가 없는 아카데미의 알림 메일을 이 서버로 보낸다(보낸 사람 이름은 아카데미 이름).
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import Panel, { PanelButton, PanelRow, SwitchRow, panelStyle } from "components/panel/Panel";
import Loading from "components/loading/Loading";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TPlatformSettings } from "types/academies";
import OwnerMenu from "pages/owner/OwnerMenu";
import PlatformAiSection from "./PlatformAiSection";
import PlatformFrontSection from "./PlatformFrontSection";

const PlatformEmailSection = ({
  settings,
  onSaved,
}: {
  settings: TPlatformSettings;
  onSaved: (next: TPlatformSettings) => void;
}) => {
  const { PlatformAPI } = useAPIv2();
  const saved = settings.email;
  const [host, setHost] = useState("");
  const [port, setPort] = useState(String(saved.port || 587));
  const [secure, setSecure] = useState(saved.secure);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);

  const onSave = async () => {
    setBusy(true);
    try {
      const next = await PlatformAPI.UPlatformEmailSmtp({
        data: { host, port: Number(port) || 587, secure, user, pass, from },
      });
      onSaved(next);
      setHost("");
      setUser("");
      setPass("");
      setFrom("");
      alert(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const onClear = async () => {
    if (
      !window.confirm(
        i18n.t("owner:platform.mail.confirmClear")
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      onSaved(await PlatformAPI.UPlatformEmailSmtp({ data: { clear: true } }));
      alert(i18n.t("owner:platform.mail.cleared"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const onTest = async () => {
    setBusy(true);
    try {
      const { to } = await PlatformAPI.CPlatformEmailSmtpTest();
      alert(i18n.t("owner:platform.mail.testSent", { to }));
    } catch (err: any) {
      const code = err?.response?.data?.message;
      if (code === "EMAIL_ADDRESS_MISSING") {
        alert(i18n.t("owner:platform.mail.noAddress"));
      } else if (code === "EMAIL_SEND_FAILED") {
        alert(i18n.t("owner:platform.mail.sendFailed"));
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={i18n.t("owner:platform.mail.title")}
      actions={
        <>
          <PanelButton kind="primary" onClick={onSave} disabled={busy}>
            {busy ? i18n.t("owner:platform.saving") : i18n.t("owner:action.save")}
          </PanelButton>
          <PanelButton onClick={onTest} disabled={busy || !saved.configured}>
            {i18n.t("owner:platform.mail.test")}
          </PanelButton>
          <PanelButton kind="danger" onClick={onClear} disabled={busy || !saved.configured}>
            {i18n.t("owner:action.delete")}
          </PanelButton>
        </>
      }
    >
      <PanelRow label={i18n.t("owner:platform.mail.host")} htmlFor="mail-host" wide>
        <input id="mail-host" className={panelStyle.input} placeholder={saved.host || "smtp.example.com"} value={host} onChange={(e) => setHost(e.target.value)} />
      </PanelRow>
      <PanelRow label={i18n.t("owner:platform.mail.port")} htmlFor="mail-port" wide>
        <input id="mail-port" className={panelStyle.input} type="number" value={port} onChange={(e) => setPort(e.target.value)} />
      </PanelRow>
      <SwitchRow
        label={i18n.t("owner:platform.mail.tls")}
        hint={i18n.t("owner:platform.mail.tlsHint")}
        checked={secure}
        onChange={setSecure}
      />
      <PanelRow label={i18n.t("owner:platform.mail.account")} htmlFor="mail-user" wide>
        <input id="mail-user" className={panelStyle.input} placeholder={saved.user || "noreply@example.com"} value={user} onChange={(e) => setUser(e.target.value)} />
      </PanelRow>
      <PanelRow label={i18n.t("owner:user.add.password")} htmlFor="mail-pass" wide>
        <input id="mail-pass" className={panelStyle.input} type="password" autoComplete="off" placeholder={saved.configured ? i18n.t("owner:platform.mail.onlyToChange") : ""} value={pass} onChange={(e) => setPass(e.target.value)} />
      </PanelRow>
      <PanelRow label={i18n.t("owner:platform.mail.from")} htmlFor="mail-from" wide>
        <input id="mail-from" className={panelStyle.input} placeholder={saved.from || "Altsis <noreply@example.com>"} value={from} onChange={(e) => setFrom(e.target.value)} />
      </PanelRow>
    </Panel>
  );
};

const PlatformSettings = () => {
  const { PlatformAPI } = useAPIv2();
  const [settings, setSettings] = useState<TPlatformSettings | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    PlatformAPI.RPlatformSettings()
      .then((next) => {
        if (!cancelled) setSettings(next);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(true);
        ALERT_ERROR(err);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <OwnerMenu current="platform">
      {loadError && <p role="alert">{i18n.t("owner:platform.loadFailed")}</p>}
      {!settings && !loadError && <Loading height={"50vh"} />}
      {settings && (
        <>
          <PlatformAiSection settings={settings} onSaved={setSettings} />
          <PlatformEmailSection settings={settings} onSaved={setSettings} />
          <PlatformFrontSection />
        </>
      )}
    </OwnerMenu>
  );
};

export default PlatformSettings;
