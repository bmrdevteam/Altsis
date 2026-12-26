/** 소유자 기본 AI: 제공자·키·기본 모델과 고급 모델. 자체 키가 없는 아카데미가 이 키와 모델로 Alter를 쓴다. */
import { Trans } from "react-i18next";
import i18n from "i18n";
import { ChangeEvent, useEffect, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TPlatformSettings } from "types/academies";
import { PROVIDER_INFO, TProvider } from "pages/owner/academies/tab/AISettings/providers";
import ModelTierCard from "pages/owner/academies/tab/AISettings/ModelTierCard";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";

type TModelInfo = { name: string; displayName: string };

const PlatformAiSection = ({
  settings,
  onSaved,
}: {
  settings: TPlatformSettings;
  onSaved: (next: TPlatformSettings) => void;
}) => {
  const { PlatformAPI } = useAPIv2();
  const saved = settings.ai;
  const [provider, setProvider] = useState<TProvider>(saved.provider);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(
    saved.model || PROVIDER_INFO[saved.provider].defaultModel
  );
  const [models, setModels] = useState<TModelInfo[]>([]);
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const providerChanged = saved.configured && provider !== saved.provider;
  const needsKey = !saved.configured || providerChanged;

  const loadModels = async () => {
    if (!saved.configured || providerChanged) return;
    setBusy(true);
    try {
      const result = await PlatformAPI.RPlatformAiModels();
      if (result.error) {
        setNotice(i18n.t("owner:platform.ai.loadFailed"));
        return;
      }
      setModels(result.models);
      setNotice(i18n.t(result.models.length === 1 ? "owner:ai.notice.loadedOne" : "owner:ai.notice.loadedMany", { n: result.models.length }));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    loadModels();
    // 처음 열 때 한 번만 목록을 읽는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onChangeProvider = (next: TProvider) => {
    setProvider(next);
    setModels([]);
    setNotice(null);
    setModel(
      next === saved.provider && saved.model
        ? saved.model
        : PROVIDER_INFO[next].defaultModel
    );
  };

  const onSave = async () => {
    if (needsKey && !apiKey.trim()) {
      alert(
        providerChanged
          ? i18n.t("owner:platform.ai.needNewKey")
          : i18n.t("owner:platform.ai.needKey")
      );
      return;
    }
    setBusy(true);
    try {
      const result = await PlatformAPI.UPlatformAi({
        data: {
          provider,
          apiKey: apiKey.trim() || undefined,
          model: model.trim() || undefined,
        },
      });
      onSaved(result.settings);
      setApiKey("");
      setModels(result.models);
      setModel(result.settings.ai.model);
      setNotice(
        result.modelAdjusted
          ? i18n.t("owner:platform.ai.adjusted", { prev: model, model: result.settings.ai.model })
          : null
      );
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
        i18n.t("owner:platform.ai.confirmClear")
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const result = await PlatformAPI.UPlatformAi({ data: { clear: true } });
      onSaved(result.settings);
      setModels([]);
      setNotice(null);
      alert(i18n.t("owner:platform.ai.cleared"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3 className={aiStyle.sectionTitle}>{i18n.t("owner:platform.ai.title")}</h3>
      <p className={aiStyle.sectionDesc}>
        <Trans i18n={i18n} ns="owner" i18nKey="platform.ai.desc" components={{ b: <strong /> }} />
      </p>

      <div className={`${aiStyle.card} ${aiStyle.statusRow}`}>
        <div className={aiStyle.statusMeta}>
          <div className={aiStyle.statusLabel}>{i18n.t("owner:state.current")}</div>
          <div className={aiStyle.badges}>
            <span
              className={`${aiStyle.badge} ${
                saved.configured ? aiStyle.badgeOn : aiStyle.badgeOff
              }`}
            >
              {saved.configured ? i18n.t("owner:platform.ai.keySet") : i18n.t("owner:platform.ai.noKey")}
            </span>
            {saved.configured && (
              <span className={`${aiStyle.badge} ${aiStyle.badgeOff}`}>
                {PROVIDER_INFO[saved.provider].shortLabel} · {saved.model}
              </span>
            )}
            {saved.configured && saved.provider === "gemini" && (
              <span className={`${aiStyle.badge} ${aiStyle.badgeWarn}`}>
                {i18n.t("owner:ai.geminiTest")}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={aiStyle.providerGrid} role="radiogroup" aria-label={i18n.t("owner:platform.ai.providerAria")}>
        {(Object.keys(PROVIDER_INFO) as TProvider[]).map((key) => {
          const info = PROVIDER_INFO[key];
          const selected = provider === key;
          return (
            <label
              key={key}
              className={`${aiStyle.providerCard} ${
                selected ? aiStyle.providerCardSelected : ""
              }`}
            >
              <input
                type="radio"
                name="platformAiProvider"
                checked={selected}
                onChange={() => onChangeProvider(key)}
              />
              <span className={aiStyle.providerName}>{info.shortLabel}</span>
              <span className={aiStyle.providerMeta}>{info.meta}</span>
              {info.testOnly && (
                <span className={aiStyle.providerTag}>{i18n.t("owner:ai.testTag")}</span>
              )}
            </label>
          );
        })}
      </div>
      {PROVIDER_INFO[provider].note && (
        <p className={aiStyle.note}>{PROVIDER_INFO[provider].note}</p>
      )}

      <div className={aiStyle.card} style={{ marginTop: 16 }}>
        {saved.configured && !providerChanged && (
          <div className={aiStyle.keyHintBlock}>
            <div className={aiStyle.keyHintLabel}>{i18n.t("owner:platform.ai.registeredKey")}</div>
            <div className={aiStyle.keyHintValue}>
              {saved.apiKeyHint || "••••••••"}
            </div>
          </div>
        )}
        <div className={aiStyle.keyFormRow}>
          <Input
            appearence="flat"
            label={saved.configured && !providerChanged ? i18n.t("owner:platform.ai.newKeyOptional") : i18n.t("owner:ai.key")}
            type="password"
            placeholder={i18n.t("owner:ai.enterKey")}
            value={apiKey}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setApiKey(e.target.value)
            }
          />
        </div>
        <p className={aiStyle.sectionDesc} style={{ marginTop: 8 }}>
          <a
            href={PROVIDER_INFO[provider].keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={aiStyle.link}
          >
            {PROVIDER_INFO[provider].keyUrlLabel}
          </a>
        </p>

        {notice && <p className={aiStyle.modelNotice}>{notice}</p>}
        <div className={aiStyle.modelControls}>
          <Button
            type="ghost"
            onClick={loadModels}
            disabled={busy || !saved.configured || providerChanged}
          >
            {i18n.t("owner:platform.ai.reload")}
          </Button>
          <label className={aiStyle.checkboxLabel}>
            <input
              type="checkbox"
              checked={useCustomModel}
              onChange={(e) => setUseCustomModel(e.target.checked)}
            />
            {i18n.t("owner:ai.custom")}
          </label>
        </div>
        {useCustomModel ? (
          <Input
            appearence="flat"
            label={i18n.t("owner:ai.modelName")}
            placeholder={i18n.t("owner:ai.modelExample", { model: PROVIDER_INFO[provider].defaultModel })}
            value={model}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setModel(e.target.value)
            }
          />
        ) : (
          <select
            className={aiStyle.modelSelect}
            aria-label={i18n.t("owner:ai.defaultModel")}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          >
            {models.length > 0 ? (
              models.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.displayName} ({m.name})
                </option>
              ))
            ) : (
              <option value={model}>{model}</option>
            )}
          </select>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <Button type="ghost" onClick={onSave} disabled={busy}>
            {busy ? i18n.t("owner:platform.checking") : i18n.t("owner:action.save")}
          </Button>
          {saved.configured && (
            <Button type="ghost" onClick={onClear} disabled={busy}>
              {i18n.t("owner:platform.ai.clear")}
            </Button>
          )}
        </div>
        <p className={aiStyle.sectionDesc} style={{ marginTop: 8 }}>
          {i18n.t("owner:platform.ai.saveHint")}
        </p>
      </div>
      {saved.configured && (
        <div style={{ marginTop: 16 }}>
          <ModelTierCard location="platform/ai/upper-model" savedBase={`${saved.provider}/${saved.model}`} />
        </div>
      )}
    </section>
  );
};

export default PlatformAiSection;
