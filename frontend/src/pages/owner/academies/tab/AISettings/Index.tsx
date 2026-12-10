/**
 * @file Academy Pid Page Tab Item - AI Settings
 *
 * @version 1.0
 */
import { useEffect, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import ExternalMcpServers from "./ExternalMcpServers";
import style from "./Index.module.scss";
import { PROVIDER_INFO, TProvider } from "./providers";
import { TPlatformAiAvailability, TSettingSource } from "types/academies";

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
    PROVIDER_INFO.openai.defaultModel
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
  const [showCompliance, setShowCompliance] = useState(true);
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
    options?: { adjusted?: boolean; previousModel?: string | null }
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
          : `사용 가능한 모델 목록을 불러와 '${model}'을(를) 적용했습니다.`
      );
    } else if (list.length > 0) {
      setModelNotice(
        `이 API 키로 사용 가능한 모델 ${list.length}개를 불러왔습니다.`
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
            setAiModel(
              model || PROVIDER_INFO[resolvedProvider].defaultModel
            );
          }
        }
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

  const onClickToggleWebSearch = async () => {
    const next = props.academyData.webSearchEnabled !== true;
    if (
      !window.confirm(
        next
          ? "웹 검색을 켜시겠습니까? 선생님의 공개 질문이 설정된 AI 제공자의 웹 검색으로 나갑니다. 학생 연락처는 빼지만, 기본은 꺼져 있습니다."
          : "웹 검색을 끄시겠습니까? 도구 목록에서 바로 빠집니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { webSearchEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleImageGen = async () => {
    const next = props.academyData.imageGenEnabled !== true;
    if (
      !window.confirm(
        next
          ? "이미지 생성을 켜시겠습니까? 채팅에서만 그림을 만들고, 예약과 이벤트에서는 만들지 않습니다. 실존하는 학생이나 사람은 거절합니다. 기본은 꺼져 있습니다."
          : "이미지 생성을 끄시겠습니까? 도구 목록에서 바로 빠집니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { imageGenEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleSchedules = async () => {
    const next = props.academyData.alterSchedulesEnabled !== true;
    if (
      !window.confirm(
        next
          ? "예약 실행을 켜시겠습니까? 선생님이 만든 예약이 정해진 때에 학원 AI 키로 실행됩니다."
          : "예약 실행을 끄시겠습니까? 이미 만든 예약은 실행되지 않고 건너뜁니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterSchedulesEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleEventTriggers = async () => {
    const next = props.academyData.alterEventTriggersEnabled !== true;
    if (
      !window.confirm(
        next
          ? "이벤트 예약을 켜시겠습니까? 1:1 메시지 내용은 예약마다 동의해야 AI에 전달됩니다."
          : "이벤트 예약을 끄시겠습니까? 이미 만든 예약은 더 이상 새 이벤트를 받지 않습니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterEventTriggersEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleMcp = async () => {
    const next = props.academyData.alterMcpEnabled !== true;
    if (
      !window.confirm(
        next
          ? "외부 AI 연결(MCP)을 켜시겠습니까? 교사가 만든 개인 접근 토큰으로 외부 AI 앱이 그 교사의 할 일·일정·수업·결재 대기·학점 규정을 읽을 수 있습니다. 학생 기록과 평가는 내보내지 않습니다."
          : "외부 AI 연결(MCP)을 끄시겠습니까? 이미 만든 토큰으로도 더 이상 조회할 수 없습니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterMcpEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleStudentMode = async () => {
    const next = props.academyData.alterStudentModeEnabled !== true;
    if (
      !window.confirm(
        next
          ? "학생 모드를 켜시겠습니까? 학교·학기 AI 권한에서 학생을 허용한 곳의 학생이 Alter와 대화합니다. 학생 대화 내용은 AI 제공자에게 전달됩니다. 학생은 본인 개인 일정·리마인더와 사용법 안내만 쓰고, 다른 사람 정보와 성적·기록은 볼 수 없습니다."
          : "학생 모드를 끄시겠습니까? 학생 계정에서 Alter가 사라집니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterStudentModeEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleDm = async () => {
    const next = props.academyData.alterDmEnabled !== true;
    if (
      !window.confirm(
        next
          ? "Alter 1:1 메시지를 켜시겠습니까? 교사가 부탁하면 Alter가 이번 학기에 등록된 사람에게 보낼 메시지의 확인 카드를 만들고, 교사가 카드를 누르면 교사 이름으로 보냅니다."
          : "Alter 1:1 메시지를 끄시겠습니까? Alter가 더 이상 메시지 보내기 카드를 만들지 않습니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterDmEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleGoogle = async () => {
    const next = props.academyData.alterGoogleCalendarEnabled !== true;
    if (
      !window.confirm(
        next
          ? "구글 캘린더 연결을 켜시겠습니까? 교사가 설정에서 본인 구글 캘린더를 연결하면 Alter가 그 일정을 읽고, 확인 카드를 누른 뒤 일정을 넣습니다."
          : "구글 캘린더 연결을 끄시겠습니까? 이미 연결한 교사도 Alter에서 구글 일정을 읽거나 넣지 못합니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterGoogleCalendarEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleDrive = async () => {
    const next = props.academyData.alterGoogleDriveEnabled !== true;
    if (
      !window.confirm(
        next
          ? "구글 드라이브 연결을 켜시겠습니까? 교사가 설정에서 본인 구글 드라이브를 연결하고 파일을 고르면, Alter가 고른 파일만 읽습니다."
          : "구글 드라이브 연결을 끄시겠습니까? 이미 연결한 교사도 Alter에서 드라이브 파일을 읽지 못합니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterGoogleDriveEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickToggleExternalMcp = async () => {
    const next = props.academyData.alterExternalMcpEnabled !== true;
    if (
      !window.confirm(
        next
          ? "외부 MCP 서버 연결을 켜시겠습니까? 아래에서 허용한 서버의 허용한 도구만 교사 채팅에서 Alter가 부르고, 그때 Alter가 적은 인자가 그 서버로 갑니다."
          : "외부 MCP 서버 연결을 끄시겠습니까? Alter가 더 이상 외부 도구를 부르지 않습니다."
      )
    ) {
      return;
    }
    try {
      const { academy } = await AcademyAPI.UAcademyAiEnabled({
        params: { academyId: props.academyData.academyId },
        data: { alterExternalMcpEnabled: next },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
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
          `API 키를 저장했습니다.\n'${previousModel}'는 이 키에서 사용할 수 없어 '${syncedModel}'로 자동 변경했습니다.`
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
      const { valid, error, suggestedModel, models } = await AIAPI.TestAiApiKey({
        data: { apiKey: apiKey.trim(), aiModel, provider: aiProvider },
      });
      if (valid) {
        if (models?.length) {
          setAvailableModels(models);
        }
        if (suggestedModel && suggestedModel !== aiModel) {
          setAiModel(suggestedModel);
          setModelNotice(
            `테스트 결과 '${suggestedModel}'을(를) 사용합니다. 저장하면 이 모델이 적용됩니다.`
          );
          alert(
            `API 키가 유효합니다.\n선택한 모델은 사용할 수 없어 ${suggestedModel}로 전환했습니다.\n저장하면 이 모델이 함께 적용됩니다.`
          );
        } else {
          alert(
            error ? `API 키가 유효합니다.\n${error}` : "API 키가 유효합니다."
          );
        }
      } else {
        alert(`API 키가 유효하지 않습니다.\n${error || ""}`);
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
        const { models, aiModel: model, modelAdjusted } = await AcademyAPI.RAcademyAiApiKey({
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
            `'${aiModel}'는 목록에 없어 '${list[0].name}'을(를) 선택했습니다. 저장하면 적용됩니다.`
          );
        } else {
          setModelNotice(
            `사용 가능한 모델 ${list.length}개를 불러왔습니다.`
          );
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
        <h3 className={style.sectionTitle}>AI 기능</h3>
        <p className={style.sectionDesc}>
          {showKeyEditor
            ? "CTRL 모듈 on/off와 월 토큰 한도는 소유자가 플랜에서 설정합니다. 소유자 기본 모델을 쓰거나, 아카데미 자체 API 키를 등록해 쓸 수 있습니다."
            : "CTRL 모듈 on/off와 월 토큰 한도는 플랜 탭에서 설정합니다. 기본 모델은 플랫폼 설정에서, 자체 API 키는 아카데미 관리자 플랜 페이지에서 등록합니다."}
        </p>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>현재 상태</div>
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

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>예약 실행</div>
            <p className={style.sectionDesc}>
              선생님이 만든 Alter 예약을 정해진 때와 이벤트에 맞춰 실행합니다.
              이벤트 예약은 이 설정과 아래 설정이 모두 켜져야 합니다. 기본은
              꺼져 있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterSchedulesEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterSchedulesEnabled ? "예약 실행 켜짐" : "예약 실행 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleSchedules}
          >
            {props.academyData.alterSchedulesEnabled ? "예약 실행 끄기" : "예약 실행 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>이벤트 예약</div>
            <p className={style.sectionDesc}>
              제출, 게시, 결재 요청, 학교 일정, 1:1 메시지를 모아 Alter를
              실행합니다. 기본은 꺼져 있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterEventTriggersEnabled
                    ? style.badgeOn
                    : style.badgeOff
                }`}
              >
                {props.academyData.alterEventTriggersEnabled
                  ? "이벤트 예약 켜짐"
                  : "이벤트 예약 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleEventTriggers}
          >
            {props.academyData.alterEventTriggersEnabled
              ? "이벤트 예약 끄기"
              : "이벤트 예약 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>외부 AI 연결 (MCP)</div>
            <p className={style.sectionDesc}>
              교사가 설정에서 만든 개인 접근 토큰으로 외부 AI 앱이 그 교사의 할 일,
              학교 일정, 내 수업, 결재 대기, 학점 규정, 제품 안내를 읽습니다. 저장은
              하지 않고 학생 기록·평가·명단은 내보내지 않습니다. 기본은 꺼져
              있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterMcpEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterMcpEnabled ? "외부 AI 연결 켜짐" : "외부 AI 연결 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleMcp}
          >
            {props.academyData.alterMcpEnabled ? "외부 AI 연결 끄기" : "외부 AI 연결 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>학생 모드</div>
            <p className={style.sectionDesc}>
              학생 계정에도 Alter를 엽니다. 학교·학기 AI 권한에서 학생을 허용한
              곳에서만 보입니다. 학생은 본인 개인 일정·리마인더와 사용법 안내만
              쓰고, 다른 사람 정보와 성적·평가·기록은 볼 수 없습니다. 기본은 꺼져
              있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterStudentModeEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterStudentModeEnabled ? "학생 모드 켜짐" : "학생 모드 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleStudentMode}
          >
            {props.academyData.alterStudentModeEnabled ? "학생 모드 끄기" : "학생 모드 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>Alter 1:1 메시지</div>
            <p className={style.sectionDesc}>
              교사가 부탁하면 Alter가 이번 학기에 등록된 교사·학생 한 명에게 보낼
              1:1 메시지의 확인 카드를 만듭니다. 받는 사람과 글 전체를 카드에서
              확인하고 누른 뒤에만 교사 이름으로 보냅니다. 학생 계정에는 열지
              않습니다. 기본은 꺼져 있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterDmEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterDmEnabled ? "1:1 메시지 켜짐" : "1:1 메시지 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleDm}
          >
            {props.academyData.alterDmEnabled ? "1:1 메시지 끄기" : "1:1 메시지 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>구글 캘린더 연결</div>
            <p className={style.sectionDesc}>
              교사가 설정의 「외부 연결」에서 본인 구글 캘린더를 연결하면 Alter가
              그 일정을 함께 읽고, 확인 카드를 누른 뒤 일정을 넣습니다. 다른
              사람을 초대하거나 일정을 지우지는 않습니다. 학생 계정에는 열지
              않습니다. 기본은 꺼져 있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterGoogleCalendarEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterGoogleCalendarEnabled ? "구글 캘린더 켜짐" : "구글 캘린더 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleGoogle}
          >
            {props.academyData.alterGoogleCalendarEnabled ? "구글 캘린더 끄기" : "구글 캘린더 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>구글 드라이브 연결</div>
            <p className={style.sectionDesc}>
              교사가 설정의 「외부 연결」에서 본인 구글 드라이브를 연결하고 파일을
              고르면, Alter가 고른 파일만 읽습니다. 드라이브 전체를 보거나 파일을
              고치지 않습니다. 학생 계정에는 열지 않습니다. 기본은 꺼져 있습니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.alterGoogleDriveEnabled ? style.badgeOn : style.badgeOff
                }`}
              >
                {props.academyData.alterGoogleDriveEnabled ? "구글 드라이브 켜짐" : "구글 드라이브 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleDrive}
          >
            {props.academyData.alterGoogleDriveEnabled ? "구글 드라이브 끄기" : "구글 드라이브 켜기"}
          </Button>
        </div>

        {props.showExternalMcp ? (
          <>
            <div className={`${style.card} ${style.statusRow}`}>
              <div className={style.statusMeta}>
                <div className={style.statusLabel}>외부 MCP 서버 연결</div>
                <p className={style.sectionDesc}>
                  소유자가 등록하고 허용한 외부 MCP 서버의 도구를 교사 채팅에서
                  Alter가 부릅니다. 학생 계정과 예약 실행에는 열지 않습니다. 기본은
                  꺼져 있습니다.
                </p>
                <div className={style.badges}>
                  <span
                    className={`${style.badge} ${
                      props.academyData.alterExternalMcpEnabled ? style.badgeOn : style.badgeOff
                    }`}
                  >
                    {props.academyData.alterExternalMcpEnabled ? "외부 MCP 켜짐" : "외부 MCP 꺼짐"}
                  </span>
                </div>
              </div>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={onClickToggleExternalMcp}
              >
                {props.academyData.alterExternalMcpEnabled ? "외부 MCP 끄기" : "외부 MCP 켜기"}
              </Button>
            </div>
            <ExternalMcpServers academyId={props.academyData.academyId} />
          </>
        ) : null}

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>웹 검색</div>
            <p className={style.sectionDesc}>
              공개 웹 검색 도구입니다. 기본은 꺼져 있고, 켜야 채팅·예약·이벤트가
              외부 검색을 호출합니다. 하루 사용자당 50회입니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.webSearchEnabled
                    ? style.badgeOn
                    : style.badgeOff
                }`}
              >
                {props.academyData.webSearchEnabled ? "웹 검색 켜짐" : "웹 검색 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleWebSearch}
          >
            {props.academyData.webSearchEnabled ? "웹 검색 끄기" : "웹 검색 켜기"}
          </Button>
        </div>

        <div className={`${style.card} ${style.statusRow}`}>
          <div className={style.statusMeta}>
            <div className={style.statusLabel}>이미지 생성</div>
            <p className={style.sectionDesc}>
              채팅에서만 그림 한 장을 만듭니다. 기본은 꺼져 있고, 예약·이벤트에서는
              만들지 않습니다. 하루 사용자당 10회, 한 장은 1024 크기까지입니다.
              실존하는 학생이나 사람은 거절합니다.
            </p>
            <div className={style.badges}>
              <span
                className={`${style.badge} ${
                  props.academyData.imageGenEnabled
                    ? style.badgeOn
                    : style.badgeOff
                }`}
              >
                {props.academyData.imageGenEnabled ? "이미지 생성 켜짐" : "이미지 생성 꺼짐"}
              </span>
            </div>
          </div>
          <Button
            type="ghost"
            style={{ borderRadius: "4px", height: "32px" }}
            onClick={onClickToggleImageGen}
          >
            {props.academyData.imageGenEnabled ? "이미지 생성 끄기" : "이미지 생성 켜기"}
          </Button>
        </div>
      </section>

      <section className={style.complianceCard}>
        <button
          type="button"
          className={style.complianceSummary}
          onClick={() => setShowCompliance((v) => !v)}
          aria-expanded={showCompliance}
        >
          <div>
            <h3 className={style.sectionTitle} style={{ marginBottom: 4 }}>
              미성년 학생 보호를 위한 아카데미 이행사항
            </h3>
            <p className={style.sectionDesc} style={{ marginBottom: 0 }}>
              {keySource === "academy"
                ? "자체 API 키를 쓰면 제공자와의 계약 당사자는 아카데미입니다."
                : "기본 모델을 써도 학생 개인정보 처리 책임은 아카데미에 있습니다."}{" "}
              법정대리인 동의, ZDR, 개인정보 처리방침 갱신 등이 필요할 수
              있습니다.
            </p>
          </div>
          <span className={style.chevron}>
            {showCompliance ? "접기 ▲" : "펼치기 ▼"}
          </span>
        </button>
        {showCompliance && (
          <div className={style.complianceBody}>
            <ul>
              <li>
                만 14세 미만 학생이 AI 기능을 사용하는 경우, 개인정보보호법에
                따라 법정대리인 동의를 받아야 합니다.
              </li>
              <li>
                OpenAI를 사용하고 만 14세 미만 학생이 있는 경우, OpenAI
                계정에서 Zero Data Retention(ZDR)을 신청해야 합니다.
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
              Altsis는 AI 사용 고지, 안전 시스템 프롬프트, 교사의 학생 AI
              대화 모니터링 기능을 기본 제공하여 위 가이드라인의 안전조치
              요건 이행을 지원합니다.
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
        <h3 className={style.sectionTitle}>AI 제공자</h3>
        <p className={style.sectionDesc}>
          사용할 AI 제공자를 선택하세요. 학생이 쓰는 서비스이므로 운영에서는
          OpenAI 또는 Anthropic을 권장합니다.
        </p>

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
        <h3 className={style.sectionTitle}>
          {PROVIDER_INFO[aiProvider].label} API 키
        </h3>
        <p className={style.sectionDesc}>
          {hasApiKey && !isEditingApiKey
            ? "등록된 키의 일부만 표시됩니다. 전체 키는 보안을 위해 다시 조회할 수 없습니다."
            : `${PROVIDER_INFO[aiProvider].label}에서 발급받은 API 키를 입력해주세요.`}{" "}
          <a
            href={PROVIDER_INFO[aiProvider].keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={style.link}
          >
            {PROVIDER_INFO[aiProvider].keyUrlLabel}
          </a>
        </p>

        <div className={style.card}>
          {providerMismatch && (
            <p className={style.providerMismatch}>
              현재 등록된 키는{" "}
              <strong>
                {PROVIDER_INFO[savedProvider!].shortLabel}
              </strong>
              용입니다. 제공자를 바꾸려면 아래에 새 API 키를 입력해 저장하세요.
            </p>
          )}

          {!showKeyForm ? (
            <div className={style.keyView}>
              <div className={style.keyHintBlock}>
                <div className={style.keyHintLabel}>등록된 API 키</div>
                <div className={style.keyMetaRow}>
                  <span className={style.keyMetaItem}>
                    <span className={style.keyMetaLabel}>제공자</span>
                    <span className={style.keyMetaValue}>
                      {savedProvider
                        ? PROVIDER_INFO[savedProvider].label
                        : PROVIDER_INFO[aiProvider].label}
                    </span>
                  </span>
                  <span className={style.keyMetaItem}>
                    <span className={style.keyMetaLabel}>모델</span>
                    <span className={style.keyMetaValue}>
                      {savedModel || aiModel}
                    </span>
                  </span>
                </div>
                <div className={style.keyHintValue}>
                  {apiKeyHint || "••••••••"}
                </div>
              </div>
              <div className={style.keyActions}>
                <Button
                  type="ghost"
                  onClick={() => {
                    setApiKey("");
                    setIsEditingApiKey(true);
                  }}
                >
                  키 변경
                </Button>
                <Button type="ghost" onClick={onClickClearApiKeyHandler}>
                  키 삭제
                </Button>
              </div>
            </div>
          ) : (
            <div className={style.keyForm}>
              {hasApiKey && (
                <div className={style.keyHintBlock}>
                  <div className={style.keyHintLabel}>현재 등록된 키</div>
                  <div className={style.keyMetaRow}>
                    <span className={style.keyMetaItem}>
                      <span className={style.keyMetaLabel}>제공자</span>
                      <span className={style.keyMetaValue}>
                        {savedProvider
                          ? PROVIDER_INFO[savedProvider].label
                          : PROVIDER_INFO[aiProvider].label}
                      </span>
                    </span>
                    <span className={style.keyMetaItem}>
                      <span className={style.keyMetaLabel}>모델</span>
                      <span className={style.keyMetaValue}>
                        {savedModel || aiModel}
                      </span>
                    </span>
                  </div>
                  <div className={style.keyHintValue}>
                    {apiKeyHint || "••••••••"}
                  </div>
                </div>
              )}
              <div className={style.keyFormRow}>
                <Input
                  appearence="flat"
                  label={hasApiKey ? "새 API 키" : "API 키"}
                  type="password"
                  placeholder="API 키를 입력하세요"
                  value={apiKey}
                  onChange={(e: any) => setApiKey(e.target.value)}
                />
                <Button
                  type="ghost"
                  onClick={onClickTestApiKeyHandler}
                  disabled={isTesting}
                >
                  {isTesting ? "테스트 중..." : "테스트"}
                </Button>
                <Button type="ghost" onClick={onClickSaveApiKeyHandler}>
                  저장
                </Button>
                {hasApiKey && (
                  <Button type="ghost" onClick={onClickCancelEditApiKey}>
                    취소
                  </Button>
                )}
                {hasApiKey && (
                  <Button type="ghost" onClick={onClickClearApiKeyHandler}>
                    키 삭제
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <section>
        <h3 className={style.sectionTitle}>AI 모델</h3>
        <p className={style.sectionDesc}>
          API 키를 저장하거나 이 화면을 열면, 해당 키로 실제 사용 가능한 모델
          목록을 자동으로 불러옵니다. OpenAI는 GPT-4o뿐 아니라 GPT-5 계열(예:
          gpt-5.6-luna)도 선택할 수 있습니다. 필요하면 &quot;모델 다시
          불러오기&quot;로 갱신하세요.
        </p>

        <div className={style.card}>
          {modelNotice && <p className={style.modelNotice}>{modelNotice}</p>}

          <div className={style.modelCurrent}>
            <div className={style.modelCurrentLabel}>현재 모델</div>
            <div className={style.modelCurrentValue}>{aiModel}</div>
          </div>

          <div className={style.modelControls}>
            <Button
              type="ghost"
              onClick={onClickLoadModelsHandler}
              disabled={isLoadingModels || (!apiKey.trim() && !hasApiKey)}
            >
              {isLoadingModels ? "조회 중..." : "모델 다시 불러오기"}
            </Button>
            <label className={style.checkboxLabel}>
              <input
                type="checkbox"
                checked={useCustomModel}
                onChange={(e) => setUseCustomModel(e.target.checked)}
              />
              직접 입력
            </label>
          </div>

          {useCustomModel ? (
            <Input
              appearence="flat"
              label="모델명"
              placeholder={`예: ${PROVIDER_INFO[aiProvider].defaultModel}`}
              value={aiModel}
              onChange={(e: any) => setAiModel(e.target.value)}
            />
          ) : (
            <select
              className={style.modelSelect}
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

          <div style={{ marginTop: "16px" }}>
            <Button type="ghost" onClick={onClickSaveModelHandler}>
              모델 저장
            </Button>
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
};

export default AISettings;
