/**
 * 글을 쓰는 AI와 그림을 만드는 AI를 두 줄로 보이고, 누른 줄 아래에 그 설정을 편다.
 * 학원 플랜(자체 키)과 소유자 기본 설정(기본 키)이 함께 쓴다. 글 설정은 화면마다 달라 children으로 받는다.
 */
import i18n from "i18n";
import { ReactNode, useEffect, useState } from "react";
import useDatabase from "hooks/useDatabase";
import { TImageAiSetting } from "types/aiModels";
import ImageAiEditor from "./ImageAiEditor";
import { PROVIDER_INFO } from "./providers";
import style from "./AiRoleList.module.scss";

type TRole = "text" | "image";

type Props = {
  /** 그림 설정을 읽고 저장하는 주소 */
  location: string;
  /** 저장된 글 AI의 "제공자/모델". 바뀌면 그림 설정을 다시 읽는다. 키가 없으면 빈 글 */
  savedText: string;
  /** 학원에서 「이미지 생성」 기능이 꺼져 있는가 */
  imageOff?: boolean;
  children: ReactNode;
};

const imageLabel = (setting: TImageAiSetting | null) => {
  if (!setting) return "";
  if (setting.selected === "none") return i18n.t("owner:ai.image.none");
  // 글 AI의 키를 함께 쓰다가 글 AI의 회사를 바꾸면 그림에 쓸 키가 없어진다.
  return setting.ready ? PROVIDER_INFO[setting.selected].shortLabel : i18n.t("owner:ai.noKey");
};

const AiRoleList = ({ location, savedText, imageOff, children }: Props) => {
  const database = useDatabase();
  const [setting, setSetting] = useState<TImageAiSetting | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<TRole | null | undefined>();
  // 누르기 전에는 글 AI가 아직 없을 때만 그것부터 넣도록 펴 둔다.
  const open = chosen === undefined ? (savedText ? null : "text") : chosen;

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    database
      .R({ location })
      .then((next: TImageAiSetting) => {
        if (!cancelled) setSetting(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, savedText]);

  const row = (role: TRole, name: string, value: string, body: ReactNode) => (
    <div className={style.role}>
      <button type="button" className={style.row} aria-expanded={open === role} onClick={() => setChosen(open === role ? null : role)}>
        <span>{name}</span>
        <span className={style.value}>{value}</span>
      </button>
      {open === role && (
        // 쓰기 시작한 칸은 첫 키를 저장한 뒤에도 접지 않는다.
        <div className={style.body} onFocus={() => setChosen(role)}>
          {body}
        </div>
      )}
    </div>
  );

  const textModel = savedText.slice(savedText.indexOf("/") + 1);
  return (
    <div className={style.list}>
      {row("text", i18n.t("owner:ai.image.textRole"), savedText ? setting?.textName || textModel : i18n.t("owner:ai.noKey"), children)}
      {row(
        "image",
        i18n.t("owner:ai.image.role"),
        failed ? "" : imageLabel(setting),
        <>
          {failed && <p role="alert">{i18n.t("owner:ai.image.failed")}</p>}
          {setting && <ImageAiEditor key={`${setting.selected}/${setting.apiKeyHint}`} location={location} setting={setting} onSaved={setSetting} />}
          {imageOff && setting && setting.selected !== "none" && <p>{i18n.t("owner:ai.image.featureOff")}</p>}
        </>
      )}
    </div>
  );
};

export default AiRoleList;
