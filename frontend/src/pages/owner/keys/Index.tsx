/** 소유자 「키 관리」: 외부 서비스 키가 되는지 보고, Altsis에 두는 키는 여기서 바꾼다. 저장한 비밀 값은 다시 보이지 않는다. */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Loading from "components/loading/Loading";
import Panel, { PanelButton, PanelRow, Tone } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import { copyClipBoard } from "functions/functions";
import { ALERT_ERROR } from "hooks/useAPIv2";
import usePlatformKeysAPI, { TKeyField, TKeyService, TKeyStates, TPlatformKeys } from "hooks/usePlatformKeysAPI";
import { PROVIDER_INFO } from "pages/owner/academies/tab/AISettings/providers";
import OwnerMenu from "pages/owner/OwnerMenu";
import KeyRow, { Badge, TKeyInput } from "./KeyRow";
import { badgeOf, KEY_SITES, TKeyBadge } from "./keyModel";
import style from "./keys.module.scss";

const FIELD_LABELS = {
  GOOGLE_CLIENT_ID: "clientId",
  GOOGLE_CLIENT_SECRET: "clientSecret",
  GOOGLE_PICKER_API_KEY: "pickerKey",
  GOOGLE_CLOUD_PROJECT_NUMBER: "projectNumber",
  PIXABAY_API_KEY: "newKey",
} as const;

const OwnerKeys = () => {
  const { t } = useTranslation("owner");
  const api = usePlatformKeysAPI();
  const [keys, setKeys] = useState<TPlatformKeys | null>(null);
  const [failed, setFailed] = useState(false);
  const [states, setStates] = useState<TKeyStates>({});
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState<TKeyService | null>(null);

  const checkAll = useCallback(async () => {
    setChecking(true);
    try {
      setStates(await api.CPlatformKeysCheck());
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setChecking(false);
    }
  }, [api]);

  useEffect(() => {
    let left = false;
    api
      .RPlatformKeys()
      .then((read) => !left && setKeys(read))
      .catch(() => !left && setFailed(true));
    checkAll();
    return () => {
      left = true;
    };
  }, [api, checkAll]);

  const inputsOf = (fields: TKeyField[]): TKeyInput[] =>
    fields.map((field) => ({ ...field, label: t(`keys.field.${FIELD_LABELS[field.name as keyof typeof FIELD_LABELS]}` as const) }));

  const saveKeys = (service: "google" | "pixabay") => async (values: Record<string, string>) => {
    const { state, ...next } = await api.UPlatformKeys(service, values);
    setKeys(next);
    setStates((before) => ({ ...before, [service]: state }));
  };
  const saveAiKey = async ({ apiKey }: Record<string, string>) => {
    await api.UPlatformAiKey(apiKey);
    setKeys(await api.RPlatformKeys());
    setStates((before) => ({ ...before, ai: "ok" }));
  };

  const rowOf = (service: TKeyService, row: { on: boolean; changeOn: string | null; due: "due" | "soon" | null }) => ({
    badge: row.on ? badgeOf(states[service], row.due) : ("off" as const),
    changeOn: row.changeOn,
    open: open === service,
    onOpen: () => setOpen(open === service ? null : service),
    onChangeDay: async (changeOn: string | null) => setKeys(await api.UPlatformKeyDay(service, changeOn)),
  });
  const fixed = (icon: string, tone: Tone, name: string, badge: TKeyBadge) => (
    <PanelRow icon={icon} tone={tone} label={name}>
      <Badge badge={badge} />
    </PanelRow>
  );

  const services = keys?.services;
  const aws = fixed("save", "orange", "AWS", badgeOf(states.aws));
  return (
    <OwnerMenu current="keys">
      <PageActions>
        <PanelButton onClick={checkAll} disabled={checking}>
          {checking ? t("platform.checking") : t("keys.checkAll")}
        </PanelButton>
      </PageActions>
      {failed && <p role="alert">{t("platform.loadFailed")}</p>}
      {!keys && !failed && <Loading height={"50vh"} />}
      {keys && services && (
        <>
          <Panel title={t("keys.here")}>
            <KeyRow
              icon="google"
              tone="blue"
              name={t("keys.name.google")}
              site={{ name: "Google", url: KEY_SITES.google }}
              inputs={inputsOf(services.google.fields)}
              onSave={saveKeys("google")}
              {...rowOf("google", services.google)}
            >
              {keys.googleRedirectUri && (
                <PanelRow label={t("keys.redirect")} hint={<span className={style.address}>{keys.googleRedirectUri}</span>}>
                  <PanelButton onClick={() => copyClipBoard(keys.googleRedirectUri)}>{t("keys.copy")}</PanelButton>
                </PanelRow>
              )}
            </KeyRow>
            <KeyRow
              icon="image"
              tone="green"
              name="Pixabay"
              site={{ name: "Pixabay", url: KEY_SITES.pixabay }}
              inputs={inputsOf(services.pixabay.fields)}
              onSave={saveKeys("pixabay")}
              {...rowOf("pixabay", services.pixabay)}
            />
            <KeyRow
              icon="sparkle"
              tone="violet"
              name={t("keys.name.ai")}
              site={{ name: PROVIDER_INFO[services.ai.provider].shortLabel, url: PROVIDER_INFO[services.ai.provider].keyUrl }}
              inputs={[{ name: "apiKey", label: t("keys.field.newKey"), secret: true, saved: services.ai.on }]}
              onSave={saveAiKey}
              {...rowOf("ai", services.ai)}
            />
          </Panel>
          {keys.awsRotatesItself && <Panel title={t("keys.itself")}>{aws}</Panel>}
          <Panel title={t("keys.onServer")}>
            {!keys.awsRotatesItself && aws}
            {fixed("list", "teal", "MongoDB", badgeOf(states.mongodb))}
            {fixed("history", "pink", "Redis", badgeOf(states.redis))}
            {fixed("pin", "gray", t("keys.name.locked"), "locked")}
          </Panel>
        </>
      )}
    </OwnerMenu>
  );
};

export default OwnerKeys;
