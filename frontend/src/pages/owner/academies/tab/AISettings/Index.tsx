/**
 * @file Academy Pid Page Tab Item - AI Settings
 *
 * @version 1.0
 */
import { Trans } from "react-i18next";
import i18n from "i18n";
import { useEffect, useState } from "react";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { PlanHint } from "../Plans/Index";
import ExternalMcpServers from "./ExternalMcpServers";
import ModelTierCard from "./ModelTierCard";
import {
  TAlterFeature,
  TAlterFeatureField,
  countEnabledFeatures,
  visibleAlterFeatures,
} from "./alterFeatures";
import style from "./Index.module.scss";
import { PROVIDER_INFO, TProvider } from "./providers";
import { TPlatformAiAvailability, TSettingSource } from "types/academies";
import { testSwitchedKey, testUseKey } from "./modelParticle";
import { keyTestErrorText, modelListErrorText } from "./keyTestText";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
  showModuleToggle?: boolean;
  /** false면 키·제공자·모델 입력을 숨긴다(소유자 화면). 기본 true(관리자 플랜). */
  showKeyEditor?: boolean;
  /** 외부 MCP 서버 관리(소유자 화면만). */
  showExternalMcp?: boolean;
};

type TModelInfo = {
  name: string;
  displayName: string;
};

const AISettings = (props: Props) => {
  const { AcademyAPI, AIAPI } = useAPIv2();
  const [aiProvider, setAiProvider] = useState<TProvider>("openai");
  const [apiKey, setApiKey] = useState<string>("");
  const [aiModel, setAiModel] = useState<string>(
    PROVIDER_INFO.openai.defaultModel,
  );
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  const [apiKeyHint, setApiKeyHint] = useState<string | null>(null);
  const [savedProvider, setSavedProvider] = useState<TProvider | null>(null);
  const [savedModel, setSavedModel] = useState<string | null>(null);
  const [isEditingApiKey, setIsEditingApiKey] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [availableModels, setAvailableModels] = useState<TModelInfo[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(false);
  const [useCustomModel, setUseCustomModel] = useState<boolean>(false);
  const [modelNotice, setModelNotice] = useState<string | null>(null);
  const [showCompliance, setShowCompliance] = useState(false);
  const [savingField, setSavingField] = useState<TAlterFeatureField | null>(
    null,
  );
  const [keySource, setKeySource] = useState<TSettingSource>("platform");
  /** 자체 키가 아직 없는데 '자체 API 키'를 고른 상태 (키를 저장하면 전환된다) */
  const [pendingAcademyKey, setPendingAcademyKey] = useState(false);
  const [platformAi, setPlatformAi] = useState<TPlatformAiAvailability>({
    available: false,
    provider: null,
    model: null,
  });
  const [isSwitchingSource, setIsSwitchingSource] = useState(false);

  const applyModels = (
    models: TModelInfo[] | undefined,
    model: string | undefined,
    options?: { adjusted?: boolean; previousModel?: string | null },
  ) => {
    const list = models || [];
    setAvailableModels(list);
    if (model) {
      setAiModel(model);
      setSavedModel(model);
    }
    if (options?.adjusted && model) {
      const prev = options.previousModel;
      setModelNotice(
        prev && prev !== model
          ? i18n.t("owner:ai.notice.autoChanged", { prev, model })
          : i18n.t("owner:ai.notice.applied", { model }),
      );
    } else if (list.length > 0) {
      setModelNotice(i18n.t(list.length === 1 ? "owner:ai.notice.loadedForKeyOne" : "owner:ai.notice.loadedForKeyMany", { n: list.length }));
    }
  };

  useEffect(() => {
    setIsLoadingModels(true);
    AcademyAPI.RAcademyAiApiKey({
      params: { academyId: props.academyData.academyId },
    })
      .then(
        ({
          aiKeySource,
          platformAi: platform,
          hasApiKey,
          apiKeyHint,
          aiModel: model,
          aiProvider: provider,
          models,
          modelAdjusted,
        }) => {
          setKeySource(aiKeySource);
          setPlatformAi(platform);
          setPendingAcademyKey(false);
          setHasApiKey(hasApiKey);
          setApiKeyHint(apiKeyHint || null);
          setIsEditingApiKey(!hasApiKey);
          const resolvedProvider =
            provider && provider in PROVIDER_INFO
              ? (provider as TProvider)
              : "gemini";
          setAiProvider(resolvedProvider);
          if (hasApiKey) {
            setSavedProvider(resolvedProvider);
            applyModels(models, model, { adjusted: modelAdjusted });
          } else {
            setSavedProvider(null);
            setSavedModel(null);
            setAvailableModels([]);
            setModelNotice(null);
            setAiModel(model || PROVIDER_INFO[resolvedProvider].defaultModel);
          }
        },
      )
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        setIsLoadingModels(false);
      });
  }, [props.academyData.academyId]);

  const onChangeProviderHandler = (provider: TProvider) => {
    setAiProvider(provider);
    setAvailableModels([]);
    setModelNotice(null);
    if (hasApiKey && savedProvider === provider) {
      setAiModel(savedModel || PROVIDER_INFO[provider].defaultModel);
      setIsLoadingModels(true);
      AcademyAPI.RAcademyAiApiKey({
        params: { academyId: props.academyData.academyId },
      })
        .then(({ models, aiModel: model, modelAdjusted }) => {
          applyModels(models, model, { adjusted: modelAdjusted });
        })
        .catch((err) => console.error(err))
        .finally(() => setIsLoadingModels(false));
    } else {
      setAiModel(PROVIDER_INFO[provider].defaultModel);
    }
  };

  const providerMismatch =
    hasApiKey && savedProvider !== null && savedProvider !== aiProvider;

  const features = visibleAlterFeatures(props.showExternalMcp === true);

  const onToggleFeature = async (feature: TAlterFeature) => {
    const next = props.academyData[feature.field] !== true;
    if (!window.confirm(next ? feature.confirmOn : feature.confirmOff)) return;
    setSavingField(feature.field);
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { [feature.field]: next },
      });
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSavingField(null);
    }
  };

  const onClickToggleAiHandler = async () => {
    if (!window.confirm(props.academyData.aiEnabled ? i18n.t("owner:ai.confirmOff") : i18n.t("owner:ai.confirmOn"))) return;

    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          aiEnabled: !props.academyData.aiEnabled,
        },
      });
      alert(i18n.t("owner:saved"));
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickSaveApiKeyHandler = async () => {
    if (!apiKey.trim()) {
      alert(i18n.t("owner:ai.needKey"));
      return;
    }

    try {
      const previousModel = aiModel;
      const {
        apiKeyHint: hint,
        aiModel: syncedModel,
        models,
        modelAdjusted,
      } = await AcademyAPI.UAcademyAiApiKey({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          apiKey: apiKey.trim(),
          aiModel,
          aiProvider,
        },
      });
      setHasApiKey(true);
      setKeySource("academy");
      setPendingAcademyKey(false);
      setApiKeyHint(hint || null);
      setSavedProvider(aiProvider);
      setApiKey("");
      setIsEditingApiKey(false);
      applyModels(models, syncedModel || aiModel, {
        adjusted: modelAdjusted,
        previousModel,
      });
      if (modelAdjusted && syncedModel && syncedModel !== previousModel) {
        alert(i18n.t("owner:ai.keySavedChanged", { prev: previousModel, model: syncedModel }));
      } else {
        alert(i18n.t("owner:saved"));
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickClearApiKeyHandler = async () => {
    if (
      !window.confirm(
        platformAi.available
          ? i18n.t("owner:ai.confirmClearKey")
          : i18n.t("owner:ai.confirmClearKeyNoDefault")
      )
    ) {
      return;
    }
    try {
      await AcademyAPI.UAcademyAiApiKey({
        params: { academyId: props.academyData.academyId },
        data: { clear: true },
      });
      setHasApiKey(false);
      setKeySource("platform");
      setPendingAcademyKey(false);
      setApiKeyHint(null);
      setSavedProvider(null);
      setSavedModel(null);
      setApiKey("");
      setIsEditingApiKey(true);
      setAvailableModels([]);
      setModelNotice(null);
      alert(i18n.t("owner:ai.keyDeleted"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickCancelEditApiKey = () => {
    setApiKey("");
    setIsEditingApiKey(false);
    if (savedProvider) {
      setAiProvider(savedProvider);
      setAiModel(savedModel || PROVIDER_INFO[savedProvider].defaultModel);
    }
  };

  const onClickTestApiKeyHandler = async () => {
    if (!apiKey.trim()) {
      alert(i18n.t("owner:ai.needKeyToTest"));
      return;
    }

    setIsTesting(true);
    try {
      const { valid, error, errorKind, suggestedModel, models } = await AIAPI.TestAiApiKey(
        {
          data: { apiKey: apiKey.trim(), aiModel, provider: aiProvider },
        },
      );
      if (valid) {
        if (models?.length) {
          setAvailableModels(models);
        }
        if (suggestedModel && suggestedModel !== aiModel) {
          setAiModel(suggestedModel);
          setModelNotice(i18n.t(testUseKey(suggestedModel), { model: suggestedModel }));
          alert(i18n.t(testSwitchedKey(suggestedModel), { model: suggestedModel }));
        } else {
          alert(error ? i18n.t("owner:ai.test.validWith", { error: keyTestErrorText(error, errorKind) }) : i18n.t("owner:ai.test.valid"));
        }
      } else {
        alert(keyTestErrorText(error, errorKind) || i18n.t("owner:ai.test.invalid"));
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsTesting(false);
    }
  };

  const onClickSaveModelHandler = async () => {
    if (!aiModel.trim()) {
      alert(i18n.t("owner:ai.needModel"));
      return;
    }

    try {
      await AcademyAPI.UAcademyAiModel({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          aiModel: aiModel.trim(),
        },
      });
      setSavedModel(aiModel.trim());
      alert(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickLoadModelsHandler = async () => {
    if (!apiKey.trim() && !hasApiKey) {
      alert(i18n.t("owner:ai.saveKeyFirst"));
      return;
    }

    setIsLoadingModels(true);
    try {
      // 저장된 키가 있으면 서버에서 목록 조회 + 불가 모델 자동 보정까지 수행
      if (hasApiKey && !apiKey.trim() && savedProvider === aiProvider) {
        const {
          models,
          aiModel: model,
          modelAdjusted,
        } = await AcademyAPI.RAcademyAiApiKey({
          params: { academyId: props.academyData.academyId },
        });
        applyModels(models, model, {
          adjusted: modelAdjusted,
          previousModel: savedModel,
        });
        return;
      }

      const { models, error, code } = await AIAPI.ListAiModels({
        data: {
          apiKey: apiKey.trim() || undefined,
          academyId: props.academyData.academyId,
          provider: aiProvider,
        },
      });
      if (error) {
        alert(modelListErrorText(error, code));
        return;
      }
      const list = models || [];
      setAvailableModels(list);
      if (list.length > 0) {
        const currentExists = list.some((m) => m.name === aiModel);
        if (!currentExists) {
          setAiModel(list[0].name);
          setModelNotice(i18n.t("owner:ai.notice.notInList", { prev: aiModel, model: list[0].name }));
        } else {
          setModelNotice(i18n.t(list.length === 1 ? "owner:ai.notice.loadedOne" : "owner:ai.notice.loadedMany", { n: list.length }));
        }
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const onSelectSource = async (next: TSettingSource) => {
    if (isSwitchingSource) return;
    if (next === "academy" && !hasApiKey) {
      // 키가 없으면 먼저 키를 받는다. 저장하면 서버가 자체 키로 전환한다.
      setPendingAcademyKey(true);
      setIsEditingApiKey(true);
      return;
    }
    setPendingAcademyKey(false);
    if (next === keySource) return;
    if (next === "platform" && !platformAi.available) {
      alert(i18n.t("owner:ai.noOwnerDefault"));
      return;
    }
    setIsSwitchingSource(true);
    try {
      const result = await AcademyAPI.UAcademyAiKeySource({
        params: { academyId: props.academyData.academyId },
        data: { source: next },
      });
      setKeySource(result.aiKeySource);
      setPlatformAi(result.platformAi);
      alert(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSwitchingSource(false);
    }
  };

  const showKeyForm = !hasApiKey || isEditingApiKey;
  const registeredProviderLabel =
    PROVIDER_INFO[savedProvider || aiProvider].label;
  const showKeyEditor = props.showKeyEditor !== false;
  const academyKeySelected = keySource === "academy" || pendingAcademyKey;
  const platformLabel = platformAi.available
    ? `${
        platformAi.provider ? PROVIDER_INFO[platformAi.provider].shortLabel : ""
      } · ${platformAi.model || i18n.t("owner:ai.defaultModel")}`
    : i18n.t("owner:ai.noOwnerDefault");

  return (
    <div className={style.root}>
      <section>
        <div className={style.sectionHead}>
          <h3 className={style.sectionTitle}>{i18n.t("owner:ai.title")}</h3>
          <PlanHint
            align="left"
            label={i18n.t("owner:ai.guideLabel")}
            text={
              showKeyEditor
                ? i18n.t("owner:ai.guideAdmin")
                : i18n.t("owner:ai.guideOwner")
            }
          />
        </div>

        <div className={style.statusRow}>
          <div className={style.statusMeta}>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.aiEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.aiEnabled ? i18n.t("owner:ai.enabled") : i18n.t("owner:ai.disabled")}
              </span>
              {keySource === "platform" ? (
                <span
                  className={`${style.badge} ${
                    platformAi.available ? style.badgeOn : style.badgeOff
                  }`}
                >
                  {platformAi.available
                    ? i18n.t("owner:ai.ownerDefaultWith", { label: platformLabel })
                    : i18n.t("owner:ai.noDefault")}
                </span>
              ) : (
                <>
                  <span
                    className={`${style.badge} ${
                      hasApiKey ? style.badgeOn : style.badgeOff
                    }`}
                  >
                    {hasApiKey ? i18n.t("owner:ai.ownKey") : i18n.t("owner:ai.noKey")}
                  </span>
                  {(savedProvider || aiProvider) === "gemini" && (
                    <span className={`${style.badge} ${style.badgeWarn}`}>
                      {i18n.t("owner:ai.geminiTest")}
                    </span>
                  )}
                  {hasApiKey && savedProvider && (
                    <span className={`${style.badge} ${style.badgeOff}`}>
                      {PROVIDER_INFO[savedProvider].shortLabel} ·{" "}
                      {savedModel || aiModel}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {props.showModuleToggle !== false && (
            <Button
              type="ghost"
              style={{ borderRadius: "4px", height: "32px" }}
              onClick={onClickToggleAiHandler}
            >
              {props.academyData.aiEnabled ? i18n.t("owner:ai.turnOff") : i18n.t("owner:ai.turnOn")}
            </Button>
          )}
        </div>

        <div className={style.featureHead}>
          <span className={style.featureHeadTitle}>{i18n.t("owner:ai.features")}</span>
          <span className={style.featureCount}>
            {i18n.t("owner:ai.featureCount", { on: countEnabledFeatures(props.academyData, features), total: features.length })}
          </span>
        </div>
        <ul className={style.featureGrid}>
          {features.map((feature) => {
            const on = props.academyData[feature.field] === true;
            return (
              <li
                key={feature.field}
                className={`${style.featureTile} ${on ? style.featureTileOn : ""}`}
              >
                <span className={style.featureIcon} aria-hidden="true">
                  <Svg type={feature.icon} width="18px" height="18px" />
                </span>
                <span className={style.featureName}>{feature.label}</span>
                <PlanHint text={feature.hint} label={i18n.t("owner:ai.featureHint", { name: feature.label })} />
                <ToggleSwitch
                  checked={on}
                  ariaLabel={on ? i18n.t("owner:plans.turnOff", { name: feature.label }) : i18n.t("owner:plans.turnOn", { name: feature.label })}
                  disabled={savingField === feature.field}
                  onChange={() => onToggleFeature(feature)}
                />
              </li>
            );
          })}
        </ul>
        {props.showExternalMcp && (
          <ExternalMcpServers academyId={props.academyData.academyId} />
        )}
      </section>

      <section className={style.complianceCard}>
        <button
          type="button"
          className={style.complianceSummary}
          onClick={() => setShowCompliance((v) => !v)}
          aria-expanded={showCompliance}
        >
          <span className={style.complianceTitle}>
            <Svg type="info-circle" width="16px" height="16px" />
            {i18n.t("owner:ai.compliance.title")}
          </span>
          <span
            className={`${style.chevron} ${
              showCompliance ? style.chevronOpen : ""
            }`}
            aria-hidden="true"
          >
            <Svg type="chevronDown" width="18px" height="18px" />
          </span>
        </button>
        {showCompliance && (
          <div className={style.complianceBody}>
            <p className={style.complianceLead}>
              {i18n.t("owner:ai.compliance.lead")}
            </p>
            <ul>
              <li>
                {i18n.t("owner:ai.compliance.consent")}
              </li>
              <li>
                {i18n.t("owner:ai.compliance.zdr")}
              </li>
              <li>
                {i18n.t("owner:ai.compliance.policy")}
              </li>
              <li>
                {i18n.t("owner:ai.compliance.guides")}{" "}
                <a
                  href="https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={style.link}
                >
                  OpenAI Under 18 API Guidance
                </a>
                {" · "}
                <a
                  href="https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={style.link}
                >
                  {i18n.t("owner:ai.compliance.anthropicGuide")}
                </a>
              </li>
            </ul>
            <p className={style.complianceFoot}>
              {i18n.t("owner:ai.compliance.foot")}
            </p>
          </div>
        )}
      </section>

      <section>
        <h3 className={style.sectionTitle}>{i18n.t("owner:ai.sourceTitle")}</h3>
        <p className={style.sectionDesc}>
          {i18n.t("owner:ai.sourceDesc")}
        </p>
        <div
          className={style.providerGrid}
          role="radiogroup"
          aria-label={i18n.t("owner:ai.sourceTitle")}
        >
          <label
            className={`${style.providerCard} ${
              !academyKeySelected ? style.providerCardSelected : ""
            }`}
          >
            <input
              type="radio"
              name="aiKeySource"
              checked={!academyKeySelected}
              disabled={isSwitchingSource}
              onChange={() => onSelectSource("platform")}
            />
            <span className={style.providerName}>{i18n.t("owner:ai.ownerDefault")}</span>
            <span className={style.providerMeta}>{platformLabel}</span>
          </label>
          <label
            className={`${style.providerCard} ${
              academyKeySelected ? style.providerCardSelected : ""
            }`}
          >
            <input
              type="radio"
              name="aiKeySource"
              checked={academyKeySelected}
              disabled={isSwitchingSource}
              onChange={() => onSelectSource("academy")}
            />
            <span className={style.providerName}>{i18n.t("owner:ai.ownKey")}</span>
            <span className={style.providerMeta}>
              {hasApiKey && savedProvider
                ? `${PROVIDER_INFO[savedProvider].shortLabel} · ${
                    savedModel || aiModel
                  }`
                : i18n.t("owner:ai.academyRegisters")}
            </span>
          </label>
        </div>
        {pendingAcademyKey && (
          <p className={style.note}>
            {showKeyEditor
              ? i18n.t("owner:ai.pendingEditor")
              : i18n.t("owner:ai.pendingOwner")}
          </p>
        )}
      </section>

      {showKeyEditor && academyKeySelected && (
        <>
          <section>
            <div className={style.sectionHead}>
              <h3 className={style.sectionTitle}>{i18n.t("owner:ai.providerTitle")}</h3>
              <PlanHint
                align="left"
                label={i18n.t("owner:ai.providerGuideLabel")}
                text={i18n.t("owner:ai.providerGuide")}
              />
            </div>

            <div className={style.providerGrid}>
              {(Object.keys(PROVIDER_INFO) as TProvider[]).map((provider) => {
                const info = PROVIDER_INFO[provider];
                const selected = aiProvider === provider;
                return (
                  <label
                    key={provider}
                    className={`${style.providerCard} ${
                      selected ? style.providerCardSelected : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="aiProvider"
                      checked={selected}
                      onChange={() => onChangeProviderHandler(provider)}
                    />
                    <span className={style.providerName}>{info.shortLabel}</span>
                    <span className={style.providerMeta}>{info.meta}</span>
                    {info.testOnly && (
                      <span className={style.providerTag}>{i18n.t("owner:ai.testTag")}</span>
                    )}
                  </label>
                );
              })}
            </div>

            {PROVIDER_INFO[aiProvider].note && (
              <p className={style.note}>{PROVIDER_INFO[aiProvider].note}</p>
            )}
          </section>

          <section>
            <div className={style.sectionHead}>
              <h3 className={style.sectionTitle}>
                {i18n.t("owner:ai.providerKey", { provider: PROVIDER_INFO[aiProvider].shortLabel })}
              </h3>
              <PlanHint
                align="left"
                label={i18n.t("owner:ai.keyGuideLabel")}
                text={
                  hasApiKey && !isEditingApiKey
                    ? i18n.t("owner:ai.keyHintMasked")
                    : i18n.t("owner:ai.keyHintEnter", { provider: PROVIDER_INFO[aiProvider].label })
                }
              />
              <a
                href={PROVIDER_INFO[aiProvider].keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={style.headLink}
                title={PROVIDER_INFO[aiProvider].keyUrlLabel}
              >
                {i18n.t("owner:ai.getKey")}
                <Svg type="openInNew" width="14px" height="14px" />
              </a>
            </div>

            <div className={style.card}>
              {providerMismatch && (
                <p className={style.providerMismatch}>
                  <Trans i18n={i18n} ns="owner" i18nKey="ai.providerMismatch" values={{ provider: PROVIDER_INFO[savedProvider!].shortLabel }} components={{ b: <strong /> }} />
                </p>
              )}

              {hasApiKey && (
                <div className={style.keyView}>
                  <span className={style.keyIcon} aria-hidden="true">
                    <Svg type="settings" width="16px" height="16px" />
                  </span>
                  <div className={style.keyHintBlock}>
                    <div className={style.keyHintValue}>
                      {apiKeyHint || "••••••••"}
                    </div>
                    <div className={style.keyMeta}>
                      {registeredProviderLabel} · {savedModel || aiModel}
                    </div>
                  </div>
                  {!isEditingApiKey && (
                    <div className={style.keyActions}>
                      <button
                        type="button"
                        className={style.textBtn}
                        onClick={() => {
                          setApiKey("");
                          setIsEditingApiKey(true);
                        }}
                      >
                        <Svg type="edit" width="14px" height="14px" />
                        {i18n.t("owner:ai.change")}
                      </button>
                      <button
                        type="button"
                        className={`${style.textBtn} ${style.textBtnDanger}`}
                        onClick={onClickClearApiKeyHandler}
                      >
                        <Svg type="trash" width="14px" height="14px" />
                        {i18n.t("owner:action.delete")}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {showKeyForm && (
                <div className={style.keyForm}>
                  <div className={style.keyFormRow}>
                    <input
                      className={style.keyInput}
                      type="password"
                      autoComplete="off"
                      aria-label={hasApiKey ? i18n.t("owner:ai.newKey") : i18n.t("owner:ai.key")}
                      placeholder={hasApiKey ? i18n.t("owner:ai.newKey") : i18n.t("owner:ai.enterKey")}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                    />
                    <Button
                      type="ghost"
                      onClick={onClickTestApiKeyHandler}
                      disabled={isTesting}
                    >
                      {isTesting ? i18n.t("owner:ai.testing") : i18n.t("owner:ai.testBtn")}
                    </Button>
                    <Button type="solid" onClick={onClickSaveApiKeyHandler}>
                      {i18n.t("owner:action.save")}
                    </Button>
                  </div>
                  {hasApiKey && (
                    <div className={style.keyActions}>
                      <button
                        type="button"
                        className={style.textBtn}
                        onClick={onClickCancelEditApiKey}
                      >
                        {i18n.t("owner:action.cancel")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section>
            <div className={style.sectionHead}>
              <h3 className={style.sectionTitle}>{i18n.t("owner:ai.modelTitle")}</h3>
              <PlanHint
                align="left"
                label={i18n.t("owner:ai.modelGuideLabel")}
                text={i18n.t("owner:ai.modelGuide")}
              />
            </div>

            <ModelTierCard location={`academies/${props.academyData.academyId}/ai/upper-model`} savedBase={hasApiKey ? `${savedProvider}/${savedModel}` : ""}>
              {modelNotice && (
                <p className={style.modelNotice}>{modelNotice}</p>
              )}

              <div className={style.modelRow}>
                {useCustomModel ? (
                  <input
                    className={style.modelSelect}
                    aria-label={i18n.t("owner:ai.modelName")}
                    placeholder={i18n.t("owner:ai.modelExample", { model: PROVIDER_INFO[aiProvider].defaultModel })}
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                  />
                ) : (
                  <select
                    className={style.modelSelect}
                    aria-label={i18n.t("alter:quality.base")}
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                  >
                    {availableModels.length > 0 ? (
                      availableModels.map((m) => (
                        <option key={m.name} value={m.name}>
                          {m.displayName} ({m.name})
                        </option>
                      ))
                    ) : (
                      <option value={aiModel}>{aiModel}</option>
                    )}
                  </select>
                )}
                <Button type="solid" onClick={onClickSaveModelHandler}>
                  {i18n.t("owner:action.save")}
                </Button>
              </div>

              <div className={style.modelControls}>
                <button
                  type="button"
                  className={style.textBtn}
                  onClick={onClickLoadModelsHandler}
                  disabled={isLoadingModels || (!apiKey.trim() && !hasApiKey)}
                >
                  <Svg type="refresh" width="14px" height="14px" />
                  {isLoadingModels ? i18n.t("owner:ai.loadingModels") : i18n.t("owner:ai.reload")}
                </button>
                <label className={style.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={useCustomModel}
                    onChange={(e) => setUseCustomModel(e.target.checked)}
                  />
                  {i18n.t("owner:ai.custom")}
                </label>
              </div>
            </ModelTierCard>
          </section>
        </>
      )}
    </div>
  );
};

export default AISettings;
