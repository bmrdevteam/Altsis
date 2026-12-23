import i18n from "i18n";
import { ChangeEvent, useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Button from "components/button/Button";
import Input from "components/input/Input";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Loading from "components/loading/Loading";
import {
  TAcademyEmailSmtp,
  TEmailNotifyTypes,
  TSettingSource,
} from "types/academies";
import style from "style/pages/admin/schools.module.scss";

const DEFAULT_TYPES: TEmailNotifyTypes = {
  classInvitation: true,
  classCancellation: true,
  classApproval: true,
  classApprovalCancel: true,
  boardInvitation: true,
  altFormApprovalRequest: true,
  altFormApprovalResult: true,
  reminder: true,
};

const TYPE_ITEMS: { key: keyof TEmailNotifyTypes }[] = [
  { key: "classInvitation" },
  { key: "classCancellation" },
  { key: "classApproval" },
  { key: "classApprovalCancel" },
  { key: "boardInvitation" },
  { key: "altFormApprovalRequest" },
  { key: "altFormApprovalResult" },
  { key: "reminder" },
];

const AdminEmail = () => {
  const { currentUser, currentSchool } = useAuth();
  const { AcademyAPI } = useAPIv2();
  const academyId = currentUser?.academyId || "";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingTypes, setSavingTypes] = useState(false);
  const [testing, setTesting] = useState(false);
  const [data, setData] = useState<TAcademyEmailSmtp | null>(null);
  /** 자체 SMTP가 아직 없는데 '자체 메일 서버'를 고른 상태 */
  const [pendingOwnSmtp, setPendingOwnSmtp] = useState(false);
  const [switching, setSwitching] = useState(false);

  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [secure, setSecure] = useState(false);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [from, setFrom] = useState("");
  const [types, setTypes] = useState<TEmailNotifyTypes>(DEFAULT_TYPES);

  const featureEnabled =
    currentSchool?.academyFeatures?.emailNotifyEnabled === true ||
    data?.emailNotifyEnabled === true;

  const load = async () => {
    if (!academyId) return;
    const next = await AcademyAPI.RAcademyEmailSmtp({
      params: { academyId },
    });
    setData(next);
    setPort(String(next.smtp?.port || 587));
    setSecure(next.smtp?.secure === true);
    setTypes({ ...DEFAULT_TYPES, ...next.emailNotifyTypes });
    setHost("");
    setUser("");
    setPass("");
    setFrom("");
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) {
          setLoadError(true);
          ALERT_ERROR(err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [academyId]);

  const handleSaveSmtp = async () => {
    if (!academyId || saving) return;
    setSaving(true);
    try {
      const next = await AcademyAPI.UAcademyEmailSmtp({
        params: { academyId },
        data: {
          host,
          port: Number(port) || 587,
          secure,
          user,
          pass,
          from,
        },
      });
      setData(next);
      setPendingOwnSmtp(false);
      setTypes({ ...DEFAULT_TYPES, ...next.emailNotifyTypes });
      setHost("");
      setUser("");
      setPass("");
      setFrom("");
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  const handleClearSmtp = async () => {
    if (!academyId || saving) return;
    const confirmMessage = data?.platformAvailable
      ? i18n.t("admin:email.clearToPlatform")
      : i18n.t("admin:email.clearStops");
    if (!window.confirm(confirmMessage)) {
      return;
    }
    setSaving(true);
    try {
      const next = await AcademyAPI.UAcademyEmailSmtp({
        params: { academyId },
        data: { clear: true },
      });
      setData(next);
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSelectSource = async (next: TSettingSource) => {
    if (!academyId || !data || switching) return;
    if (next === "academy" && !data.configured) {
      // SMTP를 먼저 받는다. 저장하면 서버가 자체 SMTP로 전환한다.
      setPendingOwnSmtp(true);
      return;
    }
    setPendingOwnSmtp(false);
    if (next === data.source) return;
    if (next === "platform" && !data.platformAvailable) {
      alert(i18n.t("admin:email.noPlatform"));
      return;
    }
    setSwitching(true);
    try {
      const updated = await AcademyAPI.UAcademyEmailSmtpSource({
        params: { academyId },
        data: { source: next },
      });
      setData(updated);
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSwitching(false);
    }
  };

  const handleSaveTypes = async () => {
    if (!academyId || savingTypes) return;
    setSavingTypes(true);
    try {
      const { emailNotifyTypes } = await AcademyAPI.UAcademyEmailNotifyTypes({
        params: { academyId },
        data: { emailNotifyTypes: types },
      });
      setTypes({ ...DEFAULT_TYPES, ...emailNotifyTypes });
      setData((prev) =>
        prev ? { ...prev, emailNotifyTypes } : prev
      );
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSavingTypes(false);
    }
  };

  const handleTest = async () => {
    if (!academyId || testing) return;
    setTesting(true);
    try {
      await AcademyAPI.CAcademyEmailSmtpTest({ params: { academyId } });
      alert(i18n.t("admin:email.testSent"));
    } catch (err: any) {
      const code = err?.response?.data?.message || err?.message;
      if (code === "EMAIL_NOTIFY_DISABLED") {
        alert(i18n.t("admin:email.notAllowed"));
      } else if (code === "EMAIL_SMTP_NOT_CONFIGURED") {
        alert(i18n.t("admin:email.noServer"));
      } else if (code === "EMAIL_ADDRESS_MISSING") {
        alert(i18n.t("admin:email.noAddress"));
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <Loading height={"calc(100vh - 55px)"} />;
  }

  if (loadError || !data) {
    return (
      <div className={style.section}>
        <div className={style.title}>{i18n.t("admin:email.title")}</div>
        <p style={{ color: "var(--accent-3)" }}>
          {i18n.t("admin:email.loadFailed")}
        </p>
      </div>
    );
  }

  const ownSmtpSelected = data.source === "academy" || pendingOwnSmtp;

  return (
    <div className={style.section}>
      <div className={style.title}>{i18n.t("admin:email.title")}</div>
      <p style={{ color: "var(--accent-3)", marginBottom: 24, lineHeight: 1.5 }}>
        {i18n.t("admin:email.intro")}
      </p>

      {!featureEnabled && (
        <p style={{ color: "var(--color-r4, #d9534f)", marginBottom: 16 }}>
          {i18n.t("admin:email.notAllowedYet")}
        </p>
      )}

      <h3 style={{ margin: "0 0 12px" }}>{i18n.t("admin:email.server")}</h3>
      <div
        role="radiogroup"
        aria-label={i18n.t("admin:email.server")}
        style={{ display: "grid", gap: 8, maxWidth: 520, marginBottom: 16 }}
      >
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <input
            type="radio"
            name="emailSmtpSource"
            checked={!ownSmtpSelected}
            disabled={switching}
            onChange={() => handleSelectSource("platform")}
          />
          <span>
            <span style={{ fontWeight: 500 }}>{i18n.t("admin:email.platform")}</span>
            <span style={{ display: "block", color: "var(--accent-3)", fontSize: 13 }}>
              {data.platformAvailable
                ? i18n.t("admin:email.platformReady")
                : i18n.t("admin:email.noPlatform")}
            </span>
          </span>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <input
            type="radio"
            name="emailSmtpSource"
            checked={ownSmtpSelected}
            disabled={switching}
            onChange={() => handleSelectSource("academy")}
          />
          <span>
            <span style={{ fontWeight: 500 }}>{i18n.t("admin:email.own")}</span>
            <span style={{ display: "block", color: "var(--accent-3)", fontSize: 13 }}>
              {i18n.t("admin:email.ownDesc")}
            </span>
          </span>
        </label>
      </div>

      {ownSmtpSelected && (
        <>
        <p style={{ color: "var(--accent-3)", marginBottom: 16 }}>
          {data.configured
            ? i18n.t("admin:email.set", { host: data.smtp.host || i18n.t("admin:email.host"), user: data.smtp.user || i18n.t("admin:email.account") })
            : i18n.t("admin:email.notSet")}
          {data.smtp.from ? i18n.t("admin:email.fromPart", { from: data.smtp.from }) : ""}
          {data.configured
            ? i18n.t("admin:email.keepNote")
            : ""}
        </p>

        <div
          style={{
            display: "grid",
            gap: 16,
            maxWidth: 520,
            marginBottom: 16,
          }}
        >
          <Input
            label={i18n.t("admin:email.host")}
            appearence="flat"
            placeholder={data.smtp.host || "smtp.example.com"}
            value={host}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setHost(e.target.value)
            }
          />
          <Input
            label={i18n.t("admin:email.port")}
            appearence="flat"
            type="number"
            value={port}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setPort(e.target.value)
            }
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontWeight: 500 }}>{i18n.t("admin:email.tls")}</div>
              <div style={{ color: "var(--accent-3)", fontSize: 13 }}>
                {i18n.t("admin:email.tlsHint")}
              </div>
            </div>
            <ToggleSwitch
              checked={secure}
              onChange={(checked: boolean) => setSecure(checked)}
            />
          </div>
          <Input
            label={i18n.t("admin:email.account")}
            appearence="flat"
            placeholder={data.smtp.user || "user@example.com"}
            value={user}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setUser(e.target.value)
            }
          />
          <Input
            label={i18n.t("admin:c.password")}
            appearence="flat"
            type="password"
            placeholder={data.configured ? i18n.t("admin:email.onlyToChange") : ""}
            value={pass}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setPass(e.target.value)
            }
          />
          <Input
            label={i18n.t("admin:email.from")}
            appearence="flat"
            placeholder={data.smtp.from || i18n.t("admin:email.fromExample")}
            value={from}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setFrom(e.target.value)
            }
          />
        </div>

        </>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 32 }}>
        <Button
          type="ghost"
          disabled={saving || !ownSmtpSelected}
          style={{ borderRadius: 4, height: 32 }}
          onClick={handleSaveSmtp}
        >
          {saving ? i18n.t("admin:email.saving") : i18n.t("admin:email.saveSmtp")}
        </Button>
        <Button
          type="ghost"
          disabled={saving || !data.configured}
          style={{ borderRadius: 4, height: 32 }}
          onClick={handleClearSmtp}
        >
          {i18n.t("admin:email.deleteSmtp")}
        </Button>
        <Button
          type="ghost"
          disabled={testing || !data.ready || !featureEnabled}
          style={{ borderRadius: 4, height: 32 }}
          onClick={handleTest}
        >
          {testing ? i18n.t("admin:email.sending") : i18n.t("admin:email.sendTest")}
        </Button>
      </div>

      <h3 style={{ margin: "0 0 12px" }}>{i18n.t("admin:email.types")}</h3>
      <p style={{ color: "var(--accent-3)", marginBottom: 16 }}>
        {i18n.t("admin:email.typesHint")}
      </p>
      <div style={{ display: "grid", gap: 12, maxWidth: 520, marginBottom: 16 }}>
        {TYPE_ITEMS.map((item) => (
          <div
            key={item.key}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 0",
              borderBottom: "1px solid var(--border-color)",
            }}
          >
            <span>{i18n.t(`admin:email.type.${item.key}` as const)}</span>
            <ToggleSwitch
              checked={types[item.key] !== false}
              onChange={(checked: boolean) =>
                setTypes((prev) => ({ ...prev, [item.key]: checked }))
              }
            />
          </div>
        ))}
      </div>
      <Button
        type="ghost"
        disabled={savingTypes}
        style={{ borderRadius: 4, height: 32 }}
        onClick={handleSaveTypes}
      >
        {savingTypes ? i18n.t("admin:email.saving") : i18n.t("admin:email.saveTypes")}
      </Button>
    </div>
  );
};

export default AdminEmail;
