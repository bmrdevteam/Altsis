import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import ColorDropdown from "components/markdown/ColorDropdown";
import { backgroundPickStyles } from "./ieum/backgroundStyle";
import { floatPosition } from "./ieum/floatPosition";
import { imageAlignOf, imageAlignStyles } from "./ieum/imageStyle";
import SiteButton, { keepSelection } from "./SiteButton";
import { TSiteEngine } from "./siteEngine";
import { TSiteState } from "./siteState";
import style from "./sitePage.module.scss";

const TEXT_BLOCKS = ["p", "h1", "h2", "h3"] as const;
const ALIGNS = [
  ["left", "alignLeft"],
  ["center", "alignCenter"],
  ["right", "alignRight"],
] as const;
const FONT_STEP = 2;
const MIN_FONT = 8;

type Props = {
  state: TSiteState;
  engine: () => TSiteEngine | null;
  onLink: () => void;
  onImage: () => void;
  panel: boolean;
  onPanel: () => void;
};

/** 고른 요소 위에 뜨는 도구 줄 */
const SiteFloatBar = ({ state, engine, onLink, onImage, panel, onPanel }: Props) => {
  const { t } = useTranslation("editor");
  const bar = useRef<HTMLDivElement>(null);
  const [coloring, setColoring] = useState<"color" | "background" | null>(null);
  const pick = state.pick!;
  const { computed } = pick;
  const many = pick.count > 1;
  const image = pick.tag === "img" && !many;
  const size = Number(computed.fontSize) || 16;
  const align = image ? imageAlignOf(computed.marginLeft, computed.marginRight) : computed.textAlign;

  // 요소 위에 두고, 자리가 없으면 아래에 둔다. 요소가 화면 밖으로 나가도 줄은 칸 안에 남는다.
  useLayoutEffect(() => {
    const box = bar.current;
    const stage = box?.parentElement;
    if (!box || !stage) return;
    const at = floatPosition(pick.rect, {
      zoom: 100,
      offsetX: stage.querySelector("iframe")?.offsetLeft ?? 0,
      offsetY: 0,
      stageWidth: stage.clientWidth,
      barWidth: box.offsetWidth,
      barHeight: box.offsetHeight,
    });
    const top = Math.max(4, Math.min(at.top, stage.clientHeight - box.offsetHeight - 4));
    box.style.left = `${at.left}px`;
    box.style.top = `${top}px`;
    box.toggleAttribute("data-low", top > stage.clientHeight / 2);
  });

  const colorButton = (kind: "color" | "background", icon: string, value: string) => (
    <span className={style.colors}>
      <button
        type="button"
        title={t(`site.${kind === "color" ? "textColor" : "background"}`)}
        aria-label={t(`site.${kind === "color" ? "textColor" : "background"}`)}
        aria-expanded={coloring === kind}
        onMouseDown={keepSelection}
        onClick={() => setColoring(coloring === kind ? null : kind)}
      >
        <Svg type={icon as any} width="18px" height="18px" />
      </button>
      {coloring === kind && (
        <ColorDropdown
          currentColor={value}
          onSelect={(color) => engine()?.setStyle(kind === "color" ? { color } : backgroundPickStyles(color, computed.backgroundImage))}
          onClose={() => setColoring(null)}
        />
      )}
    </span>
  );

  return (
    <div
      ref={bar}
      className={style.float}
      role="toolbar"
      aria-label={t("site.elementTools")}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {many && <span className={style.count}>{pick.count}</span>}
      {!many && TEXT_BLOCKS.some((tag) => tag === pick.tag) && (
        <select aria-label={t("site.block")} value={pick.tag} onChange={(event) => engine()?.setBlock(event.target.value)}>
          {TEXT_BLOCKS.map((tag) => (
            <option key={tag} value={tag}>
              {t(`site.${tag}`)}
            </option>
          ))}
        </select>
      )}
      {pick.photo && !many && <SiteButton label={t("site.changeImage")} icon="image" onClick={onImage} />}
      {!image && (
        <>
          <SiteButton label={t("site.bold")} icon="bold" on={Number(computed.fontWeight) >= 600} onClick={() => engine()?.bold()} />
          <SiteButton label={t("site.italic")} icon="italic" on={computed.fontStyle === "italic"} onClick={() => engine()?.italic()} />
          <SiteButton
            label={t("site.smaller")}
            icon="minus"
            onClick={() => engine()?.setStyle({ "font-size": `${Math.max(MIN_FONT, size - FONT_STEP)}px` })}
          />
          <span className={style.count}>{size}</span>
          <SiteButton label={t("site.bigger")} icon="plus" onClick={() => engine()?.setStyle({ "font-size": `${size + FONT_STEP}px` })} />
          {colorButton("color", "textColor", computed.color)}
          {colorButton("background", "highlightColor", computed.background)}
        </>
      )}
      {ALIGNS.map(([side, icon]) => (
        <SiteButton
          key={side}
          label={t(`site.${icon}`)}
          icon={icon}
          on={align === side}
          onClick={() => engine()?.setStyle(image ? imageAlignStyles(side) : { "text-align": side })}
        />
      ))}
      {!many && <SiteButton label={t("site.link")} icon="link" on={!!pick.link} onClick={onLink} />}
      <i className={style.line} />
      <SiteButton label={t("site.outer")} icon="border" off={many} onClick={() => engine()?.outer()} />
      <SiteButton label={t("site.up")} icon="arrowUp" off={many} onClick={() => engine()?.move(-1)} />
      <SiteButton label={t("site.down")} icon="arrowDown" off={many} onClick={() => engine()?.move(1)} />
      <SiteButton label={t("site.copy")} icon="copy" onClick={() => engine()?.duplicate()} />
      <SiteButton label={t("site.remove")} icon="trash" onClick={() => engine()?.remove()} />
      <SiteButton label={t("site.style")} icon="settings" on={panel} onClick={onPanel} />
    </div>
  );
};

export default SiteFloatBar;
