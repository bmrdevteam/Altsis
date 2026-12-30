/** 고치는 칸 옆의 「스타일」 판. 그림에 마우스를 올리면 쓰던 화면에 입혀 보이고, 누르면 바뀐다. */
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import SiteButton from "components/sitePage/SiteButton";
import type { deckHintKey } from "./deckLooks";
import type { TStyleId } from "./drawSample";
import { moodsIn, moodsOf, TMood } from "./moods";
import style from "./lookPanel.module.scss";

/** 스타일의 한 줄 설명. 발표에만 있는 스타일은 발표에 맞춘 설명이 따로 있다 */
export type TLookHintKey = `sample.lookHint.${TStyleId}` | ReturnType<typeof deckHintKey>;

type Props<T extends TStyleId> = {
  ids: readonly T[];
  /** 지금 입은 스타일 */
  worn: T | null;
  thumb: (id: T) => ReactNode;
  /** 사전(boards)에서 한 줄 설명을 찾는 열쇠 */
  hintKey?: (id: T) => TLookHintKey;
  /** 화면에만 입혀 본다. null이면 벗는다 */
  onTry: (id: T | null) => void;
  onPick: (id: T) => void;
  onClose: () => void;
};

const LookPanel = <T extends TStyleId>({ ids, worn, thumb, hintKey = (id) => `sample.lookHint.${id as TStyleId}`, onTry, onPick, onClose }: Props<T>) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  const [mood, setMood] = useState<TMood>();
  const [tried, setTried] = useState<T | null>(null);
  const told = tried ?? worn;

  const wear = (id: T | null) => {
    if (id === tried) return;
    setTried(id);
    onTry(id === worn ? null : id);
  };
  const pick = (id: T) => {
    setTried(null);
    onTry(null);
    if (id !== worn) onPick(id);
  };

  return (
    <aside className={style.panel} aria-label={t("site.look.title")}>
      <header>
        <h3>{t("site.look.title")}</h3>
        <SiteButton label={t("site.close")} icon="x" onClick={onClose} />
      </header>
      <p className={style.lead}>{t("site.look.lead")}</p>
      <div className={style.moods} role="group" aria-label={t("site.look.moodLabel")}>
        {[undefined, ...moodsIn(ids)].map((each) => (
          <button key={each ?? "all"} type="button" aria-pressed={mood === each} onClick={() => setMood(each)}>
            {t(`site.look.moods.${each ?? "all"}`)}
          </button>
        ))}
      </div>
      <div className={style.cards} onPointerLeave={() => wear(null)}>
        {ids
          .filter((id) => !mood || moodsOf(id).includes(mood))
          .map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === worn}
              onPointerEnter={(event) => event.pointerType === "mouse" && wear(id)}
              onFocus={(event) => event.currentTarget.matches(":focus-visible") && wear(id)}
              onBlur={() => wear(null)}
              onClick={() => pick(id)}
            >
              {thumb(id)}
              <strong>{nameOf(`sample.look.${id}`)}</strong>
            </button>
          ))}
      </div>
      <p className={style.hint}>{told ? nameOf(hintKey(told)) : ""}</p>
    </aside>
  );
};

export default LookPanel;
