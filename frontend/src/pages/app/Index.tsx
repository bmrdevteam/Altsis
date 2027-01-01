import i18n from "i18n";
import { Trans } from "react-i18next";
import { ReactNode, useState } from "react";
import Svg from "assets/svg/Svg";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAppInstall } from "hooks/useAppInstall";
import {
  AppPlatform,
  appBrowserLabel,
  appPlatformLabel,
} from "utils/appInstallContext";
import style from "./app.module.scss";

type GuideKey = "ios" | "android" | "desktop";

const platformMeta = (): Record<
  GuideKey,
  { icon: string; title: string; otherLabel: string; otherHint: string }
> => ({
  ios: {
    icon: "tablet",
    title: "iPhone / iPad",
    otherLabel: "iPhone / iPad",
    otherHint: i18n.t("pages:app.hint.ios"),
  },
  android: {
    icon: "phone",
    title: "Android",
    otherLabel: "Android",
    otherHint: i18n.t("pages:app.hint.android"),
  },
  desktop: {
    icon: "laptop",
    title: i18n.t("pages:app.computer"),
    otherLabel: i18n.t("pages:app.computer"),
    otherHint: i18n.t("pages:app.hint.desktop"),
  },
});

function IconWrap({ type }: { type: string }) {
  return (
    <span className={style.icon_wrap} aria-hidden>
      <Svg type={type} width="22px" height="22px" />
    </span>
  );
}

function Steps({
  items,
  ways = false,
}: {
  items: { icon: string; text: ReactNode }[];
  /** 차례가 아니라 서로 다른 방법이면 번호를 적지 않는다 */
  ways?: boolean;
}) {
  const List = ways ? "ul" : "ol";
  return (
    <List className={style.steps}>
      {items.map((item, index) => (
        <li key={index}>
          {!ways && <span className={style.step_num}>{index + 1}</span>}
          <span className={style.step_icon} aria-hidden>
            <Svg type={item.icon} width="20px" height="20px" />
          </span>
          <span>{item.text}</span>
        </li>
      ))}
    </List>
  );
}

function GuideHeading({
  guideKey,
  current,
}: {
  guideKey: GuideKey;
  current?: boolean;
}) {
  const meta = platformMeta()[guideKey];
  return (
    <div className={style.card_head}>
      <IconWrap type={meta.icon} />
      <div>
        <h2>{meta.title}</h2>
        {current && <span className={style.chip}>{i18n.t("pages:app.thisDevice")}</span>}
      </div>
    </div>
  );
}

function IosGuide({
  needsSafari,
  current,
  showHeading,
}: {
  needsSafari: boolean;
  current?: boolean;
  showHeading?: boolean;
}) {
  return (
    <>
      {showHeading && <GuideHeading guideKey="ios" current={current} />}
      {needsSafari ? (
        <p className={style.card_text}>
          {i18n.t("pages:app.ios.needsSafari")}
        </p>
      ) : (
        <Steps
          items={[
            {
              icon: "shareIos",
              text: i18n.t("pages:app.ios.step1"),
            },
            {
              icon: "addToHome",
              text: <Trans i18n={i18n} ns="pages" i18nKey="app.ios.step2" components={{ strong: <strong /> }} />,
            },
            {
              icon: "home",
              text: i18n.t("pages:app.ios.step3"),
            },
          ]}
        />
      )}
    </>
  );
}

function AndroidGuide({
  canPrompt,
  busy,
  onInstall,
  current,
  showHeading,
}: {
  canPrompt: boolean;
  busy: boolean;
  onInstall: () => void;
  current?: boolean;
  showHeading?: boolean;
}) {
  return (
    <>
      {showHeading && <GuideHeading guideKey="android" current={current} />}
      {canPrompt ? (
        <>
          <p className={style.card_text}>
            {i18n.t("pages:app.android.prompt")}
          </p>
          <div className={style.actions}>
            <button
              type="button"
              className={style.button}
              disabled={busy}
              onClick={onInstall}
            >
              <Svg type="addToHome" width="18px" height="18px" />
              {busy ? i18n.t("pages:app.opening") : i18n.t("pages:app.android.install")}
            </button>
          </div>
        </>
      ) : (
        <Steps
          items={[
            { icon: "menu", text: i18n.t("pages:app.android.step1") },
            {
              icon: "addToHome",
              text: <Trans i18n={i18n} ns="pages" i18nKey="app.android.step2" components={{ strong: <strong /> }} />,
            },
          ]}
        />
      )}
    </>
  );
}

function DesktopGuide({
  canPrompt,
  busy,
  onInstall,
  current,
  showHeading,
}: {
  canPrompt: boolean;
  busy: boolean;
  onInstall: () => void;
  current?: boolean;
  showHeading?: boolean;
}) {
  return (
    <>
      {showHeading && <GuideHeading guideKey="desktop" current={current} />}
      {canPrompt ? (
        <>
          <p className={style.card_text}>
            {i18n.t("pages:app.desktop.prompt")}
          </p>
          <div className={style.actions}>
            <button
              type="button"
              className={style.button}
              disabled={busy}
              onClick={onInstall}
            >
              <Svg type="download" width="18px" height="18px" />
              {busy ? i18n.t("pages:app.opening") : i18n.t("pages:app.desktop.install")}
            </button>
          </div>
        </>
      ) : (
        <Steps
          ways
          items={[
            {
              icon: "download",
              text: i18n.t("pages:app.desktop.address"),
            },
            {
              icon: "menu",
              text: <Trans i18n={i18n} ns="pages" i18nKey="app.desktop.menu" components={{ strong: <strong /> }} />,
            },
            {
              icon: "home",
              text: i18n.t("pages:app.desktop.safari"),
            },
          ]}
        />
      )}
    </>
  );
}

function guideFor(
  key: GuideKey,
  props: {
    iosNeedsSafari: boolean;
    canPrompt: boolean;
    busy: boolean;
    onInstall: () => void;
    current?: boolean;
    showHeading?: boolean;
  }
) {
  if (key === "ios") {
    return (
      <IosGuide
        needsSafari={props.iosNeedsSafari}
        current={props.current}
        showHeading={props.showHeading}
      />
    );
  }
  if (key === "android") {
    return (
      <AndroidGuide
        canPrompt={props.canPrompt}
        busy={props.busy}
        onInstall={props.onInstall}
        current={props.current}
        showHeading={props.showHeading}
      />
    );
  }
  return (
    <DesktopGuide
      canPrompt={props.canPrompt}
      busy={props.busy}
      onInstall={props.onInstall}
      current={props.current}
      showHeading={props.showHeading}
    />
  );
}

function primaryGuideKey(platform: AppPlatform): GuideKey {
  if (platform === "ios") return "ios";
  if (platform === "android") return "android";
  return "desktop";
}

const AppInstallPage = () => {
  const navigate = useAppNavigate();
  const install = useAppInstall();
  const [busy, setBusy] = useState(false);

  const primary = primaryGuideKey(install.platform);
  const others = (["ios", "android", "desktop"] as GuideKey[]).filter(
    (key) => key !== primary
  );

  const onInstall = async () => {
    setBusy(true);
    try {
      await install.promptInstall();
    } finally {
      setBusy(false);
    }
  };

  const guideProps = {
    iosNeedsSafari: install.iosNeedsSafari,
    canPrompt: install.canPromptInstall,
    busy,
    onInstall,
  };

  return (
    <div className={style.page}>
      <h1 className={style.title}>{i18n.t("pages:app.title")}</h1>
      <p className={style.status} aria-live="polite">
        <span className={style.status_device}>
          <Svg
            type={platformMeta()[primary].icon}
            width="18px"
            height="18px"
          />
          {appPlatformLabel(install.platform)} · {appBrowserLabel(install.browser)}
        </span>
        <span
          className={`${style.badge} ${install.installed ? style.badge_ok : ""}`}
        >
          {install.installed && (
            <Svg type="checkCircle" width="14px" height="14px" />
          )}
          {install.installed ? i18n.t("pages:app.installed") : i18n.t("pages:app.notInstalled")}
        </span>
      </p>

      {install.installed ? (
        <section className={style.card}>
          <div className={style.card_head}>
            <IconWrap type="checkCircle" />
            <h2>{i18n.t("pages:app.alreadyInstalled")}</h2>
          </div>
          <p className={style.card_text}>
            {i18n.t("pages:app.alreadyInstalledDesc")}
          </p>
        </section>
      ) : (
        <>
          <section className={style.card}>
            {guideFor(primary, { ...guideProps, current: true, showHeading: true })}
          </section>
          {others.map((key) => {
            const meta = platformMeta()[key];
            return (
              <details key={key} className={style.other}>
                <summary>
                  <IconWrap type={meta.icon} />
                  <span className={style.other_label}>
                    {meta.otherLabel}
                    <span className={style.other_hint}>{meta.otherHint}</span>
                  </span>
                  <span className={style.chevron} aria-hidden>
                    <Svg type="chevronRight" width="18px" height="18px" />
                  </span>
                </summary>
                <div className={style.other_body}>
                  {guideFor(key, { ...guideProps, showHeading: false })}
                </div>
              </details>
            );
          })}
        </>
      )}

      <section className={style.card}>
        <div className={style.card_head}>
          <IconWrap type="notification" />
          <h2>{i18n.t("pages:app.lockNoti")}</h2>
        </div>
        {install.platform === "ios" && !install.installed ? (
          <p className={style.card_text}>
            {i18n.t("pages:app.lockNotiIos")}
          </p>
        ) : (
          <p className={style.card_text}>
            {i18n.t("pages:app.lockNotiOther")}
          </p>
        )}
        <div className={style.actions}>
          <button
            type="button"
            className={`${style.button} ${style.button_ghost}`}
            onClick={() => navigate("/settings?tab=notification")}
          >
            <Svg type="notification" width="18px" height="18px" />
            {i18n.t("pages:app.openNotiSettings")}
          </button>
        </div>
      </section>
    </div>
  );
};

export default AppInstallPage;
