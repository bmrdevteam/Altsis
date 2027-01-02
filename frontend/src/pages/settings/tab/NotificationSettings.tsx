/**
 * @file Settings Page tab - NotificationSettings
 *
 * 인앱 알림 유형별 ON/OFF와 잠금화면 Web Push(마스터)를 함께 관리한다.
 * 유형 토글 OFF → 인앱·Web Push 모두 차단.
 * 잠금화면 ON → 위에서 허용한 유형이 인앱과 동일하게 잠금화면에도 표시.
 */

import i18n from "i18n";
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import { useWebPush, isWebPushSupported } from "hooks/useWebPush";

import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Divider from "components/divider/Divider";
import Select from "components/select/Select";

import { TNotificationSettings } from "types/notification";
import { isOffAtSchool } from "utils/schoolNotifications";
import { groupTitle, settingDescription, settingLabel, SettingItem, typeGroupsFor } from "./notificationSettingGroups";

const reminderTimeOptions = () => [
  { text: i18n.t("settings:notification.reminder.m15"), value: "15" },
  { text: i18n.t("settings:notification.reminder.m30"), value: "30" },
  { text: i18n.t("settings:notification.reminder.h1"), value: "60" },
  { text: i18n.t("settings:notification.reminder.d1"), value: "1440" },
];

const DEFAULT_SETTINGS: TNotificationSettings = {
  classInvitation: true,
  classCancellation: true,
  classApproval: true,
  classApprovalCancel: true,
  scheduleStart: true,
  newPost: true,
  chatMessage: true,
  soundEnabled: true,
  reminder: true,
  boardInvitation: true,
  altFormApprovalRequest: true,
  altFormApprovalResult: true,
  formDeadline: true,
  eventReminderDefault: 15,
  webPushEnabled: false,
  emailEnabled: true,
};

const NotificationSettings = () => {
  const { NotificationAPI } = useAPIv2();
  const { currentSchool, currentUser } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  // 새 디자인에서는 묶음마다 카드로 나누므로 묶음 사이 구분선을 그리지 않는다.
  const sectionDivider = isModernStyle ? null : <Divider />;
  const { enableWebPush, disableWebPush, readDeviceOn, sendTestPush } = useWebPush();

  const [settings, setSettings] =
    useState<TNotificationSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  /** 잠금화면 알림은 기기마다 켠다. 계정의 webPushEnabled가 아니라 이 기기의 등록을 보인다. */
  const [deviceOn, setDeviceOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [emailTestBusy, setEmailTestBusy] = useState(false);
  const pushSupported = isWebPushSupported();
  const emailFeatureEnabled =
    currentSchool?.academyFeatures?.emailNotifyEnabled === true;

  useEffect(() => {
    if (isLoading) {
      Promise.all([NotificationAPI.RNotificationSettings(), readDeviceOn().catch(() => false)])
        .then(([{ settings: next }, on]) => {
          setSettings({ ...DEFAULT_SETTINGS, ...next });
          setDeviceOn(on);
          setIsLoading(false);
        })
        .catch((err) => {
          ALERT_ERROR(err);
          setIsLoading(false);
        });
    }
  }, [isLoading]);

  const updateSetting = async (
    key: keyof TNotificationSettings,
    value: boolean | number
  ) => {
    try {
      const newSettings = { ...settings, [key]: value };
      const { settings: saved } = await NotificationAPI.UNotificationSettings({
        data: { [key]: value },
      });
      setSettings({ ...newSettings, ...saved });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleWebPushToggle = async (checked: boolean) => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (checked) {
        await enableWebPush();
        setDeviceOn(true);
      } else {
        await disableWebPush();
        setDeviceOn(false);
      }
    } catch (err: any) {
      const code = err?.message || err?.response?.data?.message;
      if (code === "PERMISSION_DENIED") {
        alert(
          i18n.t("settings:notification.push.denied")
        );
      } else if (
        code === "WEB_PUSH_UNSUPPORTED" ||
        code === "SERVICE_WORKER_UNSUPPORTED"
      ) {
        alert(
          i18n.t("settings:notification.push.unsupported")
        );
      } else if (code === "WEB_PUSH_NOT_CONFIGURED") {
        alert(
          i18n.t("settings:notification.push.notConfiguredDetail")
        );
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (testBusy) return;
    setTestBusy(true);
    try {
      await sendTestPush();
      alert(
        i18n.t("settings:notification.push.testSent")
      );
    } catch (err: any) {
      const code = err?.response?.data?.message || err?.message;
      if (code === "WEB_PUSH_NOT_CONFIGURED") {
        alert(i18n.t("settings:notification.push.notConfigured"));
      } else if (code === "WEB_PUSH_DISABLED") {
        alert(i18n.t("settings:notification.push.turnOnFirst"));
      } else if (code === "NO_PUSH_SUBSCRIPTION") {
        alert(
          i18n.t("settings:notification.push.noSubscription")
        );
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setTestBusy(false);
    }
  };

  const handleTestEmail = async () => {
    if (emailTestBusy) return;
    setEmailTestBusy(true);
    try {
      await NotificationAPI.CTestEmail();
      alert(
        i18n.t("settings:notification.email.testSent")
      );
    } catch (err: any) {
      const code = err?.response?.data?.message || err?.message;
      if (code === "EMAIL_NOTIFY_DISABLED") {
        alert(i18n.t("settings:notification.email.notAllowed"));
      } else if (code === "EMAIL_SMTP_NOT_CONFIGURED") {
        alert(i18n.t("settings:notification.email.noSmtp"));
      } else if (code === "EMAIL_DISABLED") {
        alert(i18n.t("settings:notification.email.turnOnFirst"));
      } else if (code === "EMAIL_ADDRESS_MISSING") {
        alert(
          i18n.t("settings:notification.email.noAddress")
        );
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setEmailTestBusy(false);
    }
  };

  const renderToggleRow = (item: SettingItem) => {
    // 학교가 끄면 오지 않으니 꺼진 모습으로 잠근다. 저장된 내 설정은 그대로라, 학교가 켜면 되돌아온다
    const offAtSchool = isOffAtSchool(currentSchool, item.key);
    return (
    <div key={item.key} className={style.setting_item}>
      <div className={style.info}>
        <label className={style.label}>{settingLabel(item.key)}</label>
        <span className={style.description}>
          {offAtSchool
            ? i18n.t("settings:notification.offAtSchool")
            : settingDescription(item.key)}
        </span>
      </div>
      <div className={style.controls}>
        <ToggleSwitch ariaLabel={settingLabel(item.key)}
          key={`${item.key}-${settings[item.key]}-${offAtSchool}`}
          defaultChecked={Boolean(settings[item.key]) && !offAtSchool}
          disabled={offAtSchool}
          onChange={(checked: boolean) => {
            updateSetting(item.key, checked);
          }}
        />
      </div>
    </div>
    );
  };

  if (isLoading) {
    return (
      <div className={style.settings_container}>
        <div className={style.container_title}>{i18n.t("settings:notification.title")}</div>
        <div className={style.description}>{i18n.t("settings:notification.loading")}</div>
      </div>
    );
  }

  return (
    <>
      <div className={style.settings_container}>
        <div className={style.container_title}>{i18n.t("settings:notification.title")}</div>
        <p
          style={{
            fontSize: 13,
            color: "var(--accent-3)",
            margin: "0 0 20px",
            lineHeight: 1.5,
          }}
        >
          {i18n.t("settings:notification.intro")}
          {emailFeatureEnabled
            ? i18n.t("settings:notification.introEmail")
            : ""}
        </p>

        <div className={style.container_subtitle}>{i18n.t("settings:notification.general")}</div>
        <div className={style.group}>
          {renderToggleRow({ key: "soundEnabled" })}
        </div>
        {sectionDivider}

        {typeGroupsFor(currentUser).map((group) => (
          <div key={group.id}>
            <div className={style.container_subtitle}>{groupTitle(group.id)}</div>
            <div className={style.group}>
              {group.items.map((item, idx) => (
                <div key={item.key}>
                  {renderToggleRow(item)}
                  {idx < group.items.length - 1 && <Divider />}
                </div>
              ))}
            </div>
            {sectionDivider}
          </div>
        ))}

        <div className={style.container_subtitle}>{i18n.t("settings:notification.reminderDefaults")}</div>
        <div className={style.group}>
          <div className={style.setting_item}>
            <div className={style.info}>
              <label className={style.label}>{i18n.t("settings:notification.reminderTime")}</label>
              <span className={style.description}>
                {i18n.t("settings:notification.reminderTimeHelp")}
              </span>
            </div>
            <div className={`${style.controls} ${style.controls_centered}`}>
              <Select
                options={reminderTimeOptions()}
                defaultSelectedValue={String(
                  settings.eventReminderDefault ?? 15
                )}
                onChange={(val: string) => {
                  updateSetting("eventReminderDefault", parseInt(val, 10));
                }}
                appearence="flat"
              />
            </div>
          </div>
        </div>
        {sectionDivider}

        <div className={style.container_subtitle}>{i18n.t("settings:notification.lockScreenSection")}</div>
        <div className={style.group}>
          <div className={style.setting_item}>
            <div className={style.info}>
              <label className={style.label}>{i18n.t("settings:notification.lockScreen")}</label>
              <span className={style.description}>
                {i18n.t("settings:notification.lockScreenHelp")}
                {!pushSupported &&
                  i18n.t("settings:notification.lockScreenUnsupported")}
              </span>
            </div>
            <div className={style.controls}>
              <ToggleSwitch
                checked={deviceOn}
                ariaLabel={i18n.t("settings:notification.lockScreen")}
                disabled={pushBusy || !pushSupported}
                onChange={handleWebPushToggle}
              />
            </div>
          </div>
          {deviceOn && pushSupported && (
            <>
              <Divider />
              <div className={style.setting_item}>
                <div className={style.info}>
                  <label className={style.label}>{i18n.t("settings:notification.testPush")}</label>
                  <span className={style.description}>
                    {i18n.t("settings:notification.testPushHelp")}
                  </span>
                </div>
                <div className={style.controls}>
                  <button
                    type="button"
                    disabled={testBusy}
                    aria-busy={testBusy}
                    onClick={handleTestPush}
                    className={style.test_push_button}
                  >
                    {testBusy ? i18n.t("settings:notification.sending") : i18n.t("settings:notification.sendTest")}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
        {emailFeatureEnabled && (
          <>
            {sectionDivider}
            <div className={style.container_subtitle}>{i18n.t("settings:notification.emailSection")}</div>
            <div className={style.group}>
              <div className={style.setting_item}>
                <div className={style.info}>
                  <label className={style.label}>{i18n.t("settings:notification.email.label")}</label>
                  <span className={style.description}>
                    {i18n.t("settings:notification.email.help")}
                  </span>
                </div>
                <div className={style.controls}>
                  <ToggleSwitch ariaLabel={i18n.t("settings:notification.email.label")}
                    key={`email-${settings.emailEnabled}`}
                    defaultChecked={Boolean(settings.emailEnabled)}
                    onChange={(checked: boolean) => {
                      updateSetting("emailEnabled", checked);
                    }}
                  />
                </div>
              </div>
              {settings.emailEnabled && (
                <>
                  <Divider />
                  <div className={style.setting_item}>
                    <div className={style.info}>
                      <label className={style.label}>{i18n.t("settings:notification.email.test")}</label>
                      <span className={style.description}>
                        {i18n.t("settings:notification.email.testHelp")}
                      </span>
                    </div>
                    <div className={style.controls}>
                      <button
                        type="button"
                        disabled={emailTestBusy}
                        aria-busy={emailTestBusy}
                        onClick={handleTestEmail}
                        className={style.test_push_button}
                      >
                        {emailTestBusy ? i18n.t("settings:notification.sending") : i18n.t("settings:notification.sendTest")}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default NotificationSettings;
