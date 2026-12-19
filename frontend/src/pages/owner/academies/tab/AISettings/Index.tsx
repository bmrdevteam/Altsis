/**
 * @file Academy Pid Page Tab Item - AI Settings
 *
 * @version 1.0
 */
import { useEffect, useState } from "react";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { PlanHint } from "../Plans/Index";
import ExternalMcpServers from "./ExternalMcpServers";
import {
  TAlterFeature,
  TAlterFeatureField,
  countEnabledFeatures,
  visibleAlterFeatures,
} from "./alterFeatures";
import style from "./Index.module.scss";
import { PROVIDER_INFO, TProvider } from "./providers";
import { TPlatformAiAvailability, TSettingSource } from "types/academies";
import { particle, withParticle } from "utils/koParticle";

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

const SUCCESS_MESSAGE = "저장되었습니다.";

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
          ? `이 API 키에서 '${prev}'를 사용할 수 없어 '${model}'로 자동 변경·저장했습니다.`
          : `사용 가능한 모델 목록을 불러와 '${model}'을(를) 적용했습니다.`,
      );
    } else if (list.length > 0) {
      setModelNotice(
        `이 API 키로 사용 가능한 모델 ${list.length}개를 불러왔습니다.`,
      );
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
    const action = props.academyData.aiEnabled ? "비활성화" : "활성화";
    if (!window.confirm(`정말 AI 기능을 ${action}하시겠습니까?`)) return;

    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          aiEnabled: !props.academyData.aiEnabled,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickSaveApiKeyHandler = async () => {
    if (!apiKey.trim()) {
      alert("API 키를 입력해주세요.");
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
        alert(
          `API 키를 저장했습니다.\n'${previousModel}'는 이 키에서 사용할 수 없어 '${syncedModel}'로 자동 변경했습니다.`,
        );
      } else {
        alert(SUCCESS_MESSAGE);
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickClearApiKeyHandler = async () => {
    if (
      !window.confirm(
        platformAi.available
          ? "자체 API 키를 삭제할까요? 삭제하면 소유자 기본 모델로 돌아갑니다."
          : "자체 API 키를 삭제할까요? 소유자 기본 모델이 없어 Alter를 쓸 수 없게 됩니다."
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
      alert("API 키를 삭제했습니다.");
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
      alert("테스트할 API 키를 입력해주세요.");
      return;
    }

    setIsTesting(true);
    try {
      const { valid, error, suggestedModel, models } = await AIAPI.TestAiApiKey(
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
          setModelNotice(
            `테스트 결과 '${suggestedModel}'${particle(suggestedModel, "을/를")} 사용합니다. 저장하면 이 모델이 적용됩니다.`,
          );
          alert(
            `API 키가 유효합니다.\n선택한 모델은 사용할 수 없어 ${withParticle(suggestedModel, "으로/로")} 전환했습니다.\n저장하면 이 모델이 함께 적용됩니다.`,
          );
        } else {
          alert(
            error ? `API 키가 유효합니다.\n${error}` : "API 키가 유효합니다.",
          );
        }
      } else {
        // 서버가 원인별 문구(키 오류/제공자 오류)를 준다. 모든 실패를 키 문제로 단정하지 않는다.
        alert(error || "API 키가 유효하지 않습니다.");
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsTesting(false);
    }
  };

  const onClickSaveModelHandler = async () => {
    if (!aiModel.trim()) {
      alert("모델명을 입력해주세요.");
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
      alert(SUCCESS_MESSAGE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickLoadModelsHandler = async () => {
    if (!apiKey.trim() && !hasApiKey) {
      alert("먼저 API 키를 입력하고 저장해주세요.");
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

      const { models, error } = await AIAPI.ListAiModels({
        data: {
          apiKey: apiKey.trim() || undefined,
          academyId: props.academyData.academyId,
          provider: aiProvider,
        },
      });
      if (error) {
        alert(error);
        return;
      }
      const list = models || [];
      setAvailableModels(list);
      if (list.length > 0) {
        const currentExists = list.some((m) => m.name === aiModel);
        if (!currentExists) {
          setAiModel(list[0].name);
          setModelNotice(
            `'${aiModel}'는 목록에 없어 '${list[0].name}'을(를) 선택했습니다. 저장하면 적용됩니다.`,
          );
        } else {
          setModelNotice(`사용 가능한 모델 ${list.length}개를 불러왔습니다.`);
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
      alert("소유자가 아직 기본 모델을 등록하지 않았습니다.");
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
      alert(SUCCESS_MESSAGE);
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
      } · ${platformAi.model || "기본 모델"}`
    : "소유자가 아직 기본 모델을 등록하지 않았습니다.";

  return (
    <div className={style.root}>
      <section>
        <div className={style.sectionHead}>
          <h3 className={style.sectionTitle}>AI 기능</h3>
          <PlanHint
            align="left"
            label="AI 기능 안내"
            text={
              showKeyEditor
                ? "CTRL 모듈 on/off와 월 Alt 한도는 소유자가 플랜에서 설정합니다. 소유자 기본 모델을 쓰거나, 아카데미 자체 API 키를 등록해 쓸 수 있습니다."
                : "CTRL 모듈 on/off와 월 Alt 한도는 플랜 탭에서 설정합니다. 기본 모델은 플랫폼 설정에서, 자체 API 키는 아카데미 관리자 플랜 페이지에서 등록합니다."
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
                {props.academyData.aiEnabled ? "AI 활성화" : "AI 비활성화"}
              </span>
              {keySource === "platform" ? (
                <span
                  className={`${style.badge} ${
                    platformAi.available ? style.badgeOn : style.badgeOff
                  }`}
                >
                  {platformAi.available
                    ? `소유자 기본 모델 · ${platformLabel}`
                    : "기본 모델 없음"}
                </span>
              ) : (
                <>
                  <span
                    className={`${style.badge} ${
                      hasApiKey ? style.badgeOn : style.badgeOff
                    }`}
                  >
                    {hasApiKey ? "자체 API 키" : "API 키 없음"}
                  </span>
                  {(savedProvider || aiProvider) === "gemini" && (
                    <span className={`${style.badge} ${style.badgeWarn}`}>
                      Gemini 테스트용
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
              {props.academyData.aiEnabled ? "AI 비활성화" : "AI 활성화"}
            </Button>
          )}
        </div>

        <div className={style.featureHead}>
          <span className={style.featureHeadTitle}>Alter 기능</span>
          <span className={style.featureCount}>
            {countEnabledFeatures(props.academyData, features)}/
            {features.length} 켜짐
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
                <PlanHint text={feature.hint} label={`${feature.label} 설명`} />
                <ToggleSwitch
                  checked={on}
                  ariaLabel={`${feature.label} ${on ? "끄기" : "켜기"}`}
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
            미성년 학생 보호 이행사항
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
              API 키 계약 당사자는 아카데미입니다. 법정대리인 동의, ZDR,
              개인정보 처리방침 갱신 등이 필요할 수 있습니다.
            </p>
            <ul>
              <li>
                만 14세 미만 학생이 AI 기능을 사용하는 경우, 개인정보보호법에
                따라 법정대리인 동의를 받아야 합니다.
              </li>
              <li>
                OpenAI를 사용하고 만 14세 미만 학생이 있는 경우, OpenAI 계정에서
                Zero Data Retention(ZDR)을 신청해야 합니다.
              </li>
              <li>
                아카데미의 개인정보 처리방침에 사용하는 AI 제공자를 처리
                위탁·국외 이전 항목으로 기재해야 합니다.
              </li>
              <li>
                제공자의 미성년자 관련 가이드라인을 확인하세요.{" "}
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
                  Anthropic 미성년자 대상 조직 가이드라인
                </a>
              </li>
            </ul>
            <p className={style.complianceFoot}>
              Altsis는 AI 사용 고지, 안전 시스템 프롬프트, 교사의 학생 AI 대화
              모니터링 기능을 기본 제공하여 위 가이드라인의 안전조치 요건 이행을
              지원합니다.
            </p>
          </div>
        )}
      </section>

      <section>
        <h3 className={style.sectionTitle}>사용할 AI 모델</h3>
        <p className={style.sectionDesc}>
          소유자 기본 모델은 사용량이 이 아카데미의 CTRL 월 토큰 한도로 관리되고
          과금됩니다. 자체 API 키를 쓰면 요금은 제공자에게 직접 내고 CTRL 한도는
          적용되지 않습니다. 사용자별 일일 Alt 한도는 두 경우 모두 적용됩니다.
        </p>
        <div
          className={style.providerGrid}
          role="radiogroup"
          aria-label="사용할 AI 모델"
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
            <span className={style.providerName}>소유자 기본 모델</span>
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
            <span className={style.providerName}>자체 API 키</span>
            <span className={style.providerMeta}>
              {hasApiKey && savedProvider
                ? `${PROVIDER_INFO[savedProvider].shortLabel} · ${
                    savedModel || aiModel
                  }`
                : "아카데미가 직접 키를 등록합니다"}
            </span>
          </label>
        </div>
        {pendingAcademyKey && (
          <p className={style.note}>
            {showKeyEditor
              ? "아래에서 API 키를 저장하면 자체 키로 전환됩니다."
              : "자체 API 키는 아카데미 관리자가 플랜 페이지에서 등록합니다."}
          </p>
        )}
      </section>

      {showKeyEditor && academyKeySelected && (
        <>
          <section>
            <div className={style.sectionHead}>
              <h3 className={style.sectionTitle}>AI 제공자</h3>
              <PlanHint
                align="left"
                label="AI 제공자 안내"
                text="사용할 AI 제공자를 선택하세요. 학생이 쓰는 서비스이므로 운영에서는 OpenAI 또는 Anthropic을 권장합니다."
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
                    <span className={style.providerName}>
                      {info.shortLabel}
                    </span>
                    <span className={style.providerMeta}>{info.meta}</span>
                    {info.testOnly && (
                      <span className={style.providerTag}>테스트용</span>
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
                {PROVIDER_INFO[aiProvider].shortLabel} API 키
              </h3>
              <PlanHint
                align="left"
                label="API 키 안내"
                text={
                  hasApiKey && !isEditingApiKey
                    ? "등록된 키의 일부만 표시됩니다. 전체 키는 보안을 위해 다시 조회할 수 없습니다."
                    : `${PROVIDER_INFO[aiProvider].label}에서 발급받은 API 키를 입력해주세요.`
                }
              />
              <a
                href={PROVIDER_INFO[aiProvider].keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={style.headLink}
                title={PROVIDER_INFO[aiProvider].keyUrlLabel}
              >
                키 발급
                <Svg type="openInNew" width="14px" height="14px" />
              </a>
            </div>

            <div className={style.card}>
              {providerMismatch && (
                <p className={style.providerMismatch}>
                  현재 등록된 키는{" "}
                  <strong>{PROVIDER_INFO[savedProvider!].shortLabel}</strong>
                  용입니다. 제공자를 바꾸려면 아래에 새 API 키를 입력해
                  저장하세요.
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
                        변경
                      </button>
                      <button
                        type="button"
                        className={`${style.textBtn} ${style.textBtnDanger}`}
                        onClick={onClickClearApiKeyHandler}
                      >
                        <Svg type="trash" width="14px" height="14px" />
                        삭제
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
                      aria-label={hasApiKey ? "새 API 키" : "API 키"}
                      placeholder={
                        hasApiKey ? "새 API 키" : "API 키를 입력하세요"
                      }
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                    />
                    <Button
                      type="ghost"
                      onClick={onClickTestApiKeyHandler}
                      disabled={isTesting}
                    >
                      {isTesting ? "테스트 중..." : "테스트"}
                    </Button>
                    <Button type="solid" onClick={onClickSaveApiKeyHandler}>
                      저장
                    </Button>
                  </div>
                  {hasApiKey && (
                    <div className={style.keyActions}>
                      <button
                        type="button"
                        className={style.textBtn}
                        onClick={onClickCancelEditApiKey}
                      >
                        취소
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section>
            <div className={style.sectionHead}>
              <h3 className={style.sectionTitle}>AI 모델</h3>
              <PlanHint
                align="left"
                label="AI 모델 안내"
                text="API 키를 저장하거나 이 화면을 열면 그 키로 실제 쓸 수 있는 모델 목록을 자동으로 불러옵니다. 목록이 바뀌었으면 '다시 불러오기'로 갱신하세요."
              />
            </div>

            <div className={style.card}>
              {modelNotice && (
                <p className={style.modelNotice}>{modelNotice}</p>
              )}

              <div className={style.modelRow}>
                {useCustomModel ? (
                  <input
                    className={style.modelSelect}
                    aria-label="모델명"
                    placeholder={`예: ${PROVIDER_INFO[aiProvider].defaultModel}`}
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                  />
                ) : (
                  <select
                    className={style.modelSelect}
                    aria-label="AI 모델"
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
                  저장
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
                  {isLoadingModels ? "조회 중..." : "다시 불러오기"}
                </button>
                <label className={style.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={useCustomModel}
                    onChange={(e) => setUseCustomModel(e.target.checked)}
                  />
                  직접 입력
                </label>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default AISettings;
