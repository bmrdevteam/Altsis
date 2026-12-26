/**
 * @file Owner Platform Settings Page
 *
 * 소유자가 모든 아카데미에 기본으로 제공하는 AI 모델과 메일 서버를 등록한다.
 * - 기본 AI: 자체 키가 없는 아카데미가 이 키로 Alter를 쓴다. 사용량은 아카데미별 CTRL 월 토큰 한도로 관리한다.
 * - 기본 메일: 자체 SMTP가 없는 아카데미의 알림 메일을 이 서버로 보낸다(보낸 사람 이름은 아카데미 이름).
 */
import { Trans } from "react-i18next";
import i18n from "i18n";
import { ChangeEvent, useEffect, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Loading from "components/loading/Loading";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TPlatformSettings } from "types/academies";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";
import pageStyle from "style/pages/admin/schools.module.scss";
import PlatformAiSection from "./PlatformAiSection";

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
    <section>
      <h3 className={aiStyle.sectionTitle}>{i18n.t("owner:platform.mail.title")}</h3>
      <p className={aiStyle.sectionDesc}>
        <Trans i18n={i18n} ns="owner" i18nKey="platform.mail.desc" components={{ b: <strong /> }} />
      </p>

      <div className={aiStyle.card}>
        <p className={aiStyle.sectionDesc}>
          {saved.configured
            ? i18n.t(saved.from ? "owner:platform.mail.configuredFrom" : "owner:platform.mail.configured", { host: saved.host, user: saved.user, from: saved.from ?? "" })
            : i18n.t("owner:platform.mail.notConfigured")}
        </p>
        <div style={{ display: "grid", gap: 16, maxWidth: 520 }}>
          <Input
            label={i18n.t("owner:platform.mail.host")}
            appearence="flat"
            placeholder={saved.host || "smtp.example.com"}
            value={host}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setHost(e.target.value)}
          />
          <Input
            label={i18n.t("owner:platform.mail.port")}
            appearence="flat"
            type="number"
            value={port}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPort(e.target.value)}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontWeight: 500 }}>{i18n.t("owner:platform.mail.tls")}</div>
              <div style={{ color: "var(--accent-3)", fontSize: 13 }}>
                {i18n.t("owner:platform.mail.tlsHint")}
              </div>
            </div>
            <ToggleSwitch
              checked={secure}
              onChange={(checked: boolean) => setSecure(checked)}
            />
          </div>
          <Input
            label={i18n.t("owner:platform.mail.account")}
            appearence="flat"
            placeholder={saved.user || "noreply@example.com"}
            value={user}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setUser(e.target.value)}
          />
          <Input
            label={i18n.t("owner:user.add.password")}
            appearence="flat"
            type="password"
            placeholder={saved.configured ? i18n.t("owner:platform.mail.onlyToChange") : ""}
            value={pass}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPass(e.target.value)}
          />
          <Input
            label={i18n.t("owner:platform.mail.from")}
            appearence="flat"
            placeholder={saved.from || "Altsis <noreply@example.com>"}
            value={from}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setFrom(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <Button type="ghost" onClick={onSave} disabled={busy}>
            {busy ? i18n.t("owner:platform.saving") : i18n.t("owner:action.save")}
          </Button>
          <Button
            type="ghost"
            onClick={onClear}
            disabled={busy || !saved.configured}
          >
            {i18n.t("owner:action.delete")}
          </Button>
          <Button
            type="ghost"
            onClick={onTest}
            disabled={busy || !saved.configured}
          >
            {i18n.t("owner:platform.mail.test")}
          </Button>
        </div>
      </div>
    </section>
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

  if (loadError) {
    return (
      <div className={pageStyle.section}>
        <div className={pageStyle.title}>{i18n.t("owner:platform.title")}</div>
        <p style={{ color: "var(--accent-3)" }}>
          {i18n.t("owner:platform.loadFailed")}
        </p>
      </div>
    );
  }
  if (!settings) return <Loading height={"calc(100vh - 55px)"} />;

  return (
    <div className={pageStyle.section}>
      <div className={pageStyle.title}>{i18n.t("owner:platform.title")}</div>
      <div className={aiStyle.root}>
        <PlatformAiSection settings={settings} onSaved={setSettings} />
        <PlatformEmailSection settings={settings} onSaved={setSettings} />
      </div>
    </div>
  );
};

export default PlatformSettings;
