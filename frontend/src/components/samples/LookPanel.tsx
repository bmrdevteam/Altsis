/**
 * 홈페이지를 고치는 칸 옆의 「스타일」 판. 그림에 마우스를 올리면 쓰던 화면에 입혀 보이고, 누르면 바뀐다.
 * 스타일이 커서 판을 열 때만 읽는다.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import SiteButton from "components/sitePage/SiteButton";
import type { TSiteLook, TWornLook } from "components/sitePage/siteLook";
import type { TStyleId } from "./drawSample";
import LookThumb, { topOf } from "./LookThumb";
import { lookFor, looksOf, MOODS, TMood } from "./siteLooks";
import { skinArt, SKINS, TSkinId } from "./skins";
import style from "./lookPanel.module.scss";

type Props = {
  worn: TWornLook;
  /** 판을 열 때의 글 */
  html: string;
  /** 화면에만 입혀 본다. null이면 벗는다 */
  onTry: (look: TSiteLook | null) => void;
  onPick: (look: TSiteLook) => void;
  onClose: () => void;
};

const LookPanel = ({ worn, html, onTry, onPick, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  const [mood, setMood] = useState<TMood>();
  const [tried, setTried] = useState<TStyleId | null>(null);
  const top = useMemo(() => topOf(html), [html]);
  const { kind } = worn;
  const told = tried ?? (worn.id as TStyleId | null);

  const wear = (id: TStyleId | null) => {
    if (id === tried) return;
    setTried(id);
    onTry(id && id !== worn.id ? lookFor(kind, id) : null);
  };
  const pick = (id: TStyleId) => {
    setTried(null);
    onTry(null);
    if (id !== worn.id) onPick(lookFor(kind, id));
  };

  return (
    <aside className={style.panel} aria-label={t("site.look.title")}>
      <header>
        <h3>{t("site.look.title")}</h3>
        <SiteButton label={t("site.close")} icon="x" onClick={onClose} />
      </header>
      <p className={style.lead}>{t("site.look.lead")}</p>
      <div className={style.moods} role="group" aria-label={t("site.look.moodLabel")}>
        {[undefined, ...MOODS].map((each) => (
          <button key={each ?? "all"} type="button" aria-pressed={mood === each} onClick={() => setMood(each)}>
            {t(`site.look.moods.${each ?? "all"}`)}
          </button>
        ))}
      </div>
      <div className={style.cards} onPointerLeave={() => wear(null)}>
        {looksOf(kind, mood).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === worn.id}
            onPointerEnter={(event) => event.pointerType === "mouse" && wear(id)}
            onFocus={(event) => event.currentTarget.matches(":focus-visible") && wear(id)}
            onBlur={() => wear(null)}
            onClick={() => pick(id)}
          >
            {kind === "app" ? (
              // 앱이 가진 그림이다(사용자가 쓴 글이 섞이지 않는다)
              <span className={style.thumb} aria-hidden dangerouslySetInnerHTML={{ __html: skinArt(SKINS[id as TSkinId]) }} />
            ) : (
              <LookThumb html={top} look={() => lookFor(kind, id)} />
            )}
            <strong>{nameOf(`sample.look.${id}`)}</strong>
          </button>
        ))}
      </div>
      <p className={style.hint}>{told ? nameOf(`sample.lookHint.${told}`) : ""}</p>
    </aside>
  );
};

export default LookPanel;
