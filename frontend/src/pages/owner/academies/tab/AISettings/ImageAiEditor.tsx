/** 그림을 만드는 AI 고르기: 제공자 한 줄씩, API 키, 저장. 저장된 키는 가린 값으로만 보인다. */
import i18n from "i18n";
import { useState } from "react";
import useDatabase from "hooks/useDatabase";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TImageAiSetting } from "types/aiModels";
import { PROVIDER_INFO } from "./providers";
import style from "./AiRoleList.module.scss";

type TChoice = TImageAiSetting["selected"];
const CHOICES: TChoice[] = ["gemini", "openai", "none"];

type Props = {
  location: string;
  setting: TImageAiSetting;
  onSaved: (next: TImageAiSetting) => void;
};

const ImageAiEditor = ({ location, setting, onSaved }: Props) => {
  const database = useDatabase();
  const [picked, setPicked] = useState<TChoice>(setting.selected);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);

  const savedHint = picked === setting.selected ? setting.apiKeyHint : null;
  const shared = picked === setting.sharedProvider;
  const placeholder = savedHint || i18n.t(shared ? "owner:ai.image.sharedKey" : "owner:ai.key");

  const pick = (next: TChoice) => {
    setPicked(next);
    setApiKey("");
  };

  const onSave = async () => {
    const key = picked === "none" ? "" : apiKey.trim();
    if (picked !== "none" && !key && !savedHint && !shared) {
      alert(i18n.t("owner:ai.needKey"));
      return;
    }
    setSaving(true);
    try {
      const next = await database.U({ location, data: { provider: picked, ...(key ? { apiKey: key } : {}) } });
      alert(i18n.t("owner:saved"));
      setApiKey("");
      onSaved(next);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div role="radiogroup" aria-label={i18n.t("owner:ai.image.role")}>
        {CHOICES.map((one) => (
          <label key={one} className={style.choice}>
            <input type="radio" name="aiImageProvider" checked={picked === one} onChange={() => pick(one)} />
            <span>{one === "none" ? i18n.t("owner:ai.image.none") : PROVIDER_INFO[one].shortLabel}</span>
          </label>
        ))}
      </div>
      {picked !== "none" && (
        <input
          className={style.key}
          type="password"
          autoComplete="off"
          aria-label={i18n.t("owner:ai.key")}
          placeholder={placeholder}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
        />
      )}
      <button type="button" className={style.save} onClick={onSave} disabled={saving}>
        {i18n.t("owner:action.save")}
      </button>
    </>
  );
};

export default ImageAiEditor;
