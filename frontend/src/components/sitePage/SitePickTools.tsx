import { useTranslation } from "react-i18next";
import RibbonColor from "components/editorRibbon/RibbonColor";
import { backgroundPickStyles } from "./ieum/backgroundStyle";
import { imageAlignOf, imageAlignStyles } from "./ieum/imageStyle";
import SiteButton from "./SiteButton";
import { TSiteEngine } from "./siteEngine";
import type { TSitePick } from "./siteState";
import ribbon from "components/editorRibbon/ribbon.module.scss";

const TEXT_BLOCKS = ["p", "h1", "h2", "h3"] as const;
const ALIGNS = [
  ["left", "alignLeft"],
  ["center", "alignCenter"],
  ["right", "alignRight"],
] as const;
const FONT_STEP = 2;
const MIN_FONT = 8;

type Props = {
  pick: TSitePick | null;
  engine: () => TSiteEngine | null;
  onLink: () => void;
  onImage: () => void;
  onCrop: () => void;
  onFind: () => void;
  panel: boolean;
  onPanel: () => void;
};

/** 도구 줄의 「홈」: 고른 요소의 모양과 자리. 고른 것이 없으면 쉰다 */
const SitePickTools = ({ pick, engine, onLink, onImage, onCrop, onFind, panel, onPanel }: Props) => {
  const { t } = useTranslation("editor");
  const computed = pick?.computed;
  const off = !pick;
  const many = !!pick && pick.count > 1;
  const image = pick?.tag === "img" && !many;
  const size = Number(computed?.fontSize) || 16;
  const align = image ? imageAlignOf(computed!.marginLeft, computed!.marginRight) : computed?.textAlign;

  const colorButton = (kind: "color" | "background", icon: string, value?: string) => (
    <RibbonColor
      key={kind}
      icon={icon}
      label={t(`site.${kind === "color" ? "textColor" : "background"}`)}
      value={value}
      off={off}
      onSelect={(color) => engine()?.setStyle(kind === "color" ? { color } : backgroundPickStyles(color, computed?.backgroundImage ?? ""))}
    />
  );

  return (
    <>
      {many && <span className={ribbon.count}>{pick.count}</span>}
      {pick && !many && TEXT_BLOCKS.some((tag) => tag === pick.tag) && (
        <select aria-label={t("site.block")} value={pick.tag} onChange={(event) => engine()?.setBlock(event.target.value)}>
          {TEXT_BLOCKS.map((tag) => (
            <option key={tag} value={tag}>
              {t(`site.${tag}`)}
            </option>
          ))}
        </select>
      )}
      {pick?.photo && !many && <SiteButton label={t("site.changeImage")} icon="image" onClick={onImage} />}
      {pick?.crop && !many && <SiteButton label={t("crop.name")} icon="crop" onClick={onCrop} />}
      {!image && (
        <>
          <SiteButton label={t("site.bold")} icon="bold" on={Number(computed?.fontWeight) >= 600} off={off} onClick={() => engine()?.bold()} />
          <SiteButton label={t("site.italic")} icon="italic" on={computed?.fontStyle === "italic"} off={off} onClick={() => engine()?.italic()} />
          <SiteButton
            label={t("site.smaller")}
            icon="minus"
            off={off}
            onClick={() => engine()?.setStyle({ "font-size": `${Math.max(MIN_FONT, size - FONT_STEP)}px` })}
          />
          <span className={ribbon.count}>{pick ? size : ""}</span>
          <SiteButton label={t("site.bigger")} icon="plus" off={off} onClick={() => engine()?.setStyle({ "font-size": `${size + FONT_STEP}px` })} />
          {colorButton("color", "textColor", computed?.color)}
          {colorButton("background", "highlightColor", computed?.background)}
        </>
      )}
      {ALIGNS.map(([side, icon]) => (
        <SiteButton
          key={side}
          label={t(`site.${icon}`)}
          icon={icon}
          on={align === side}
          off={off}
          onClick={() => engine()?.setStyle(image ? imageAlignStyles(side) : { "text-align": side })}
        />
      ))}
      {!many && <SiteButton label={t("site.link")} icon="link" on={!!pick?.link} off={off} onClick={onLink} />}
      <span className={ribbon.line} />
      <SiteButton label={t("site.outer")} icon="border" off={off || many} onClick={() => engine()?.outer()} />
      <SiteButton label={t("site.up")} icon="arrowUp" off={off || many} onClick={() => engine()?.move(-1)} />
      <SiteButton label={t("site.down")} icon="arrowDown" off={off || many} onClick={() => engine()?.move(1)} />
      {pick?.free && !many && <SiteButton label={t("site.goHome")} icon="refresh" onClick={() => engine()?.goHome()} />}
      <SiteButton label={t("site.copy")} icon="copy" off={off} onClick={() => engine()?.duplicate()} />
      <SiteButton label={t("site.remove")} icon="trash" off={off} onClick={() => engine()?.remove()} />
      <SiteButton label={t("site.style")} icon="settings" on={panel && !off} off={off} onClick={onPanel} />
      <SiteButton label={t("find.find")} icon="search" onClick={onFind} />
    </>
  );
};

export default SitePickTools;
