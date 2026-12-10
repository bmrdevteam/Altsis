/**
 * @file Owner Platform Settings Page
 *
 * 소유자가 모든 아카데미에 기본으로 제공하는 AI 모델과 메일 서버를 등록한다.
 * - 기본 AI: 자체 키가 없는 아카데미가 이 키로 Alter를 쓴다. 사용량은 아카데미별 CTRL 월 토큰 한도로 관리한다.
 * - 기본 메일: 자체 SMTP가 없는 아카데미의 알림 메일을 이 서버로 보낸다(보낸 사람 이름은 아카데미 이름).
 */
import { ChangeEvent, useEffect, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Loading from "components/loading/Loading";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TPlatformSettings } from "types/academies";
import {
  PROVIDER_INFO,
  TProvider,
} from "pages/owner/academies/tab/AISettings/providers";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";
import pageStyle from "style/pages/admin/schools.module.scss";

const SUCCESS_MESSAGE = "저장되었습니다.";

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
        setNotice("저장된 키로 모델 목록을 불러오지 못했습니다. 키를 확인해 주세요.");
        return;
      }
      setModels(result.models);
      setNotice(`사용 가능한 모델 ${result.models.length}개를 불러왔습니다.`);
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
          ? "제공자를 바꾸려면 새 API 키를 입력해 주세요."
          : "API 키를 입력해 주세요."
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
          ? `'${model}'는 이 키에서 쓸 수 없어 '${result.settings.ai.model}'로 저장했습니다.`
          : null
      );
      alert(SUCCESS_MESSAGE);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const onClear = async () => {
    if (
      !window.confirm(
        "기본 AI 키를 삭제할까요? 자체 키가 없는 아카데미는 Alter를 쓸 수 없게 됩니다."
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
      alert("기본 AI 키를 삭제했습니다.");
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3 className={aiStyle.sectionTitle}>기본 AI 모델</h3>
      <p className={aiStyle.sectionDesc}>
        자체 API 키를 등록하지 않은 아카데미는 이 키와 모델로 Alter를 씁니다.
        아카데미별 사용량은 각 아카데미 <strong>플랜 → CTRL 월 토큰 한도</strong>로
        제한하고, 그 사용량이 과금 기준이 됩니다. 자체 키를 쓰는 아카데미의 사용량은
        CTRL에 잡히지 않습니다.
      </p>

      <div className={`${aiStyle.card} ${aiStyle.statusRow}`}>
        <div className={aiStyle.statusMeta}>
          <div className={aiStyle.statusLabel}>현재 상태</div>
          <div className={aiStyle.badges}>
            <span
              className={`${aiStyle.badge} ${
                saved.configured ? aiStyle.badgeOn : aiStyle.badgeOff
              }`}
            >
              {saved.configured ? "기본 키 등록됨" : "기본 키 없음"}
            </span>
            {saved.configured && (
              <span className={`${aiStyle.badge} ${aiStyle.badgeOff}`}>
                {PROVIDER_INFO[saved.provider].shortLabel} · {saved.model}
              </span>
            )}
            {saved.configured && saved.provider === "gemini" && (
              <span className={`${aiStyle.badge} ${aiStyle.badgeWarn}`}>
                Gemini 테스트용
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={aiStyle.providerGrid} role="radiogroup" aria-label="기본 AI 제공자">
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
                <span className={aiStyle.providerTag}>테스트용</span>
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
            <div className={aiStyle.keyHintLabel}>등록된 기본 키</div>
            <div className={aiStyle.keyHintValue}>
              {saved.apiKeyHint || "••••••••"}
            </div>
          </div>
        )}
        <div className={aiStyle.keyFormRow}>
          <Input
            appearence="flat"
            label={saved.configured && !providerChanged ? "새 API 키 (바꿀 때만)" : "API 키"}
            type="password"
            placeholder="API 키를 입력하세요"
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
            모델 다시 불러오기
          </Button>
          <label className={aiStyle.checkboxLabel}>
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
            placeholder={`예: ${PROVIDER_INFO[provider].defaultModel}`}
            value={model}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setModel(e.target.value)
            }
          />
        ) : (
          <select
            className={aiStyle.modelSelect}
            aria-label="기본 모델"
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
            {busy ? "확인 중…" : "저장"}
          </Button>
          {saved.configured && (
            <Button type="ghost" onClick={onClear} disabled={busy}>
              키 삭제
            </Button>
          )}
        </div>
        <p className={aiStyle.sectionDesc} style={{ marginTop: 8 }}>
          저장할 때 키로 모델 목록을 조회해 확인합니다. 선택한 모델을 쓸 수 없으면
          사용 가능한 모델로 맞춰 저장합니다.
        </p>
      </div>
    </section>
  );
};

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
      alert(SUCCESS_MESSAGE);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const onClear = async () => {
    if (
      !window.confirm(
        "기본 메일 서버를 삭제할까요? 자체 SMTP가 없는 아카데미는 메일 알림이 멈춥니다."
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      onSaved(await PlatformAPI.UPlatformEmailSmtp({ data: { clear: true } }));
      alert("기본 메일 서버를 삭제했습니다.");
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
      alert(`테스트 메일을 ${to}(으)로 보냈습니다.`);
    } catch (err: any) {
      const code = err?.response?.data?.message;
      if (code === "EMAIL_ADDRESS_MISSING") {
        alert("소유자 계정에 메일 주소가 없습니다. 프로필에 메일을 등록해 주세요.");
      } else if (code === "EMAIL_SEND_FAILED") {
        alert("메일을 보내지 못했습니다. 서버·계정·비밀번호를 확인해 주세요.");
      } else {
        ALERT_ERROR(err);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3 className={aiStyle.sectionTitle}>기본 메일 서버</h3>
      <p className={aiStyle.sectionDesc}>
        자체 SMTP를 등록하지 않은 아카데미는 이 서버로 알림 메일을 보냅니다. 보낸
        사람 이름은 아카데미 이름으로, 회신 주소는 아카데미 대표 메일로 바뀝니다.
        아카데미별 메일 알림 허용은 각 아카데미의 <strong>이메일</strong> 탭에서
        정합니다.
      </p>

      <div className={aiStyle.card}>
        <p className={aiStyle.sectionDesc}>
          {saved.configured
            ? `설정됨 · ${saved.host} / ${saved.user}${
                saved.from ? ` · 보낸 주소 ${saved.from}` : ""
              } · 비워 둔 항목은 기존 값을 유지합니다.`
            : "아직 설정되지 않았습니다."}
        </p>
        <div style={{ display: "grid", gap: 16, maxWidth: 520 }}>
          <Input
            label="호스트"
            appearence="flat"
            placeholder={saved.host || "smtp.example.com"}
            value={host}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setHost(e.target.value)}
          />
          <Input
            label="포트"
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
              <div style={{ fontWeight: 500 }}>보안 연결 (TLS/SSL)</div>
              <div style={{ color: "var(--accent-3)", fontSize: 13 }}>
                보통 465는 켜고, 587은 끕니다.
              </div>
            </div>
            <ToggleSwitch
              checked={secure}
              onChange={(checked: boolean) => setSecure(checked)}
            />
          </div>
          <Input
            label="계정"
            appearence="flat"
            placeholder={saved.user || "noreply@example.com"}
            value={user}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setUser(e.target.value)}
          />
          <Input
            label="비밀번호"
            appearence="flat"
            type="password"
            placeholder={saved.configured ? "변경할 때만 입력" : ""}
            value={pass}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPass(e.target.value)}
          />
          <Input
            label="보낸 주소"
            appearence="flat"
            placeholder={saved.from || "Altsis <noreply@example.com>"}
            value={from}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setFrom(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <Button type="ghost" onClick={onSave} disabled={busy}>
            {busy ? "저장 중…" : "저장"}
          </Button>
          <Button
            type="ghost"
            onClick={onClear}
            disabled={busy || !saved.configured}
          >
            삭제
          </Button>
          <Button
            type="ghost"
            onClick={onTest}
            disabled={busy || !saved.configured}
          >
            테스트 보내기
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
        <div className={pageStyle.title}>플랫폼 기본 설정</div>
        <p style={{ color: "var(--accent-3)" }}>
          설정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
      </div>
    );
  }
  if (!settings) return <Loading height={"calc(100vh - 55px)"} />;

  return (
    <div className={pageStyle.section}>
      <div className={pageStyle.title}>플랫폼 기본 설정</div>
      <div className={aiStyle.root}>
        <PlatformAiSection settings={settings} onSaved={setSettings} />
        <PlatformEmailSection settings={settings} onSaved={setSettings} />
      </div>
    </div>
  );
};

export default PlatformSettings;
