import i18n from "i18n";
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Panel, { PanelButton, PanelRow, Segmented, SwitchRow, panelStyle } from "components/panel/Panel";
import Loading from "components/loading/Loading";
import {
  TAcademyEmailSmtp,
  TEmailNotifyTypes,
  TSettingSource,
} from "types/academies";
import AcademyMenu from "pages/admin/AcademyMenu";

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

  /** 누르면 바로 저장한다. 서버는 유형 전체를 받는다 */
  const handleToggleType = async (key: keyof TEmailNotifyTypes, on: boolean) => {
    if (!academyId || savingTypes) return;
    setSavingTypes(true);
    try {
      const { emailNotifyTypes } = await AcademyAPI.UAcademyEmailNotifyTypes({
        params: { academyId },
        data: { emailNotifyTypes: { ...types, [key]: on } },
      });
      setTypes({ ...DEFAULT_TYPES, ...emailNotifyTypes });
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
      <AcademyMenu current="email">
        <p role="alert">{i18n.t("admin:email.loadFailed")}</p>
      </AcademyMenu>
    );
  }

  const ownSmtpSelected = data.source === "academy" || pendingOwnSmtp;

  return (
    <AcademyMenu current="email">
      {!featureEnabled && (
        <p role="note" className={panelStyle.notice}>
          {i18n.t("admin:email.notAllowedYet")}
        </p>
      )}

      <Panel
        title={i18n.t("admin:email.server")}
        actions={
          <>
            {ownSmtpSelected && (
              <PanelButton kind="primary" disabled={saving} onClick={handleSaveSmtp}>
                {i18n.t(saving ? "admin:email.saving" : "common:action.save")}
              </PanelButton>
            )}
            <PanelButton disabled={testing || !data.ready || !featureEnabled} onClick={handleTest}>
              {i18n.t(testing ? "admin:email.sending" : "admin:email.sendTest")}
            </PanelButton>
            {data.configured && (
              <PanelButton kind="danger" disabled={saving} onClick={handleClearSmtp}>
                {i18n.t("admin:email.deleteSmtp")}
              </PanelButton>
            )}
          </>
        }
      >
        <PanelRow
          label={i18n.t("admin:email.use")}
          hint={!ownSmtpSelected && !data.platformAvailable ? i18n.t("admin:email.noPlatform") : undefined}
          wide
        >
          <Segmented
            label={i18n.t("admin:email.server")}
            value={ownSmtpSelected ? "academy" : "platform"}
            options={[
              { value: "platform", label: i18n.t("admin:email.platform") },
              { value: "academy", label: i18n.t("admin:email.own") },
            ]}
            onChange={handleSelectSource}
          />
        </PanelRow>
        {ownSmtpSelected && (
          <>
            <PanelRow label={i18n.t("admin:email.host")} htmlFor="smtp-host" wide>
              <input id="smtp-host" className={panelStyle.input} placeholder={data.smtp.host || "smtp.example.com"} value={host} onChange={(e) => setHost(e.target.value)} />
            </PanelRow>
            <PanelRow label={i18n.t("admin:email.port")} htmlFor="smtp-port" wide>
              <input id="smtp-port" className={panelStyle.input} type="number" value={port} onChange={(e) => setPort(e.target.value)} />
            </PanelRow>
            <SwitchRow
              label={i18n.t("admin:email.tls")}
              hint={i18n.t("admin:email.tlsHint")}
              checked={secure}
              onChange={setSecure}
            />
            <PanelRow label={i18n.t("admin:email.account")} htmlFor="smtp-user" wide>
              <input id="smtp-user" className={panelStyle.input} placeholder={data.smtp.user || "user@example.com"} value={user} onChange={(e) => setUser(e.target.value)} />
            </PanelRow>
            <PanelRow label={i18n.t("admin:c.password")} htmlFor="smtp-pass" wide>
              <input id="smtp-pass" className={panelStyle.input} type="password" autoComplete="off" placeholder={data.configured ? i18n.t("admin:email.onlyToChange") : ""} value={pass} onChange={(e) => setPass(e.target.value)} />
            </PanelRow>
            <PanelRow label={i18n.t("admin:email.from")} htmlFor="smtp-from" wide>
              <input id="smtp-from" className={panelStyle.input} placeholder={data.smtp.from || i18n.t("admin:email.fromExample")} value={from} onChange={(e) => setFrom(e.target.value)} />
            </PanelRow>
          </>
        )}
      </Panel>

      <Panel title={i18n.t("admin:email.types")}>
        {TYPE_ITEMS.map((item) => (
          <SwitchRow
            key={item.key}
            label={i18n.t(`admin:email.type.${item.key}` as const)}
            checked={types[item.key] !== false}
            disabled={savingTypes}
            onChange={(on) => handleToggleType(item.key, on)}
          />
        ))}
      </Panel>
    </AcademyMenu>
  );
};

export default AdminEmail;
