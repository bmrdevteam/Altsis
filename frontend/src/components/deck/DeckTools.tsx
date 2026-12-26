import { useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import ColorDropdown from "components/markdown/ColorDropdown";
import SiteButton, { keepSelection } from "components/sitePage/SiteButton";
import bar from "components/sitePage/sitePage.module.scss";
import type { DeckController, TDeckState } from "./deckBundle";

/** 새 쪽의 짜임. 엔진의 이름 그대로 */
const LAYOUTS = [
  "titleSlide",
  "titleContent",
  "twoContent",
  "titleOnly",
  "blank",
] as const;
const SHAPES = [
  "rect",
  "roundRect",
  "ellipse",
  "triangle",
  "rightArrow",
  "wedgeRoundRectCallout",
  "star5",
  "line",
  "lineArrow",
] as const;
const EDGES = ["left", "centerH", "right", "top", "centerV", "bottom"] as const;
const ALIGNS = [
  ["left", "alignLeft"],
  ["center", "alignCenter"],
  ["right", "alignRight"],
] as const;
const TABLE_TOOLS = [
  ["insert-row", "tableInsertDown"],
  ["delete-row", "tableDeleteRow"],
  ["insert-col", "tableInsertRight"],
  ["delete-col", "tableDeleteColumn"],
] as const;
const TABLE_SIZE = 3;

type Props = {
  state: TDeckState;
  deck: DeckController;
  onImage: () => void;
  onShow: () => void;
};
type TColorKind = "textColor" | "fill" | "stroke" | "background";

/** 발표를 고치는 도구 줄. 고른 것에 쓸 수 있는 도구만 뒤에 붙는다. */
const DeckTools = ({ state, deck, onImage, onShow }: Props) => {
  const { t } = useTranslation("editor");
  const [coloring, setColoring] = useState<TColorKind | null>(null);
  const { pick, drawing } = state;
  const writable = pick && ["text", "shape", "table"].includes(pick.kind);
  const filled = pick && ["text", "shape", "table"].includes(pick.kind);
  const lined =
    pick && ["text", "shape", "line", "picture"].includes(pick.kind);

  const color = (
    kind: TColorKind,
    icon: string,
    value: string | undefined,
    onSelect: (value: string | null) => void,
  ) => (
    <span className={bar.colors}>
      <button
        type="button"
        title={t(`slides.${kind}`)}
        aria-label={t(`slides.${kind}`)}
        aria-expanded={coloring === kind}
        onMouseDown={keepSelection}
        onClick={() => setColoring(coloring === kind ? null : kind)}
      >
        <Svg type={icon as any} width="18px" height="18px" />
      </button>
      {coloring === kind && (
        <ColorDropdown
          currentColor={value}
          onSelect={onSelect}
          onClose={() => setColoring(null)}
        />
      )}
    </span>
  );
  /** 고르면 바로 하는 목록 */
  const menu = <T extends string>(
    name: "newPage" | "shape" | "arrange",
    items: readonly T[],
    onPick: (item: T) => void,
  ) => (
    <select
      aria-label={t(`slides.${name}`)}
      value=""
      onChange={(event) => onPick(event.target.value as T)}
    >
      <option value="" hidden>
        {t(`slides.${name}`)}
      </option>
      {items.map((item) => (
        <option key={item} value={item}>
          {t(`slides.${name}s.${item}` as any)}
        </option>
      ))}
    </select>
  );

  return (
    <div
      className={bar.tools}
      role="toolbar"
      aria-label={t("slides.tools")}
      data-keep-edit
    >
      <SiteButton
        label={t("site.undo")}
        icon="undo"
        off={!state.canUndo}
        onClick={() => deck.undo()}
      />
      <SiteButton
        label={t("site.redo")}
        icon="redo"
        off={!state.canRedo}
        onClick={() => deck.redo()}
      />
      {menu("newPage", LAYOUTS, (layout) => deck.addPage(layout))}
      <SiteButton
        label={t("slides.textBox")}
        icon="text"
        on={drawing === "textbox"}
        onClick={() => deck.draw(drawing === "textbox" ? null : "textbox")}
      />
      {menu("shape", SHAPES, (shape) => deck.draw(shape))}
      <SiteButton label={t("site.image")} icon="image" onClick={onImage} />
      <SiteButton
        label={t("site.blocks.table")}
        icon="table"
        onClick={() => deck.addTable(TABLE_SIZE, TABLE_SIZE)}
      />
      <span className={bar.line} />
      {writable && (
        <>
          <SiteButton
            label={t("site.smaller")}
            icon="minus"
            onClick={() => deck.resizeText(-1)}
          />
          <span className={bar.count}>{pick.size ?? ""}</span>
          <SiteButton
            label={t("site.bigger")}
            icon="plus"
            onClick={() => deck.resizeText(1)}
          />
          <SiteButton
            label={t("site.bold")}
            icon="bold"
            on={pick.bold}
            onClick={() => deck.toggle("bold")}
          />
          <SiteButton
            label={t("site.italic")}
            icon="italic"
            on={pick.italic}
            onClick={() => deck.toggle("italic")}
          />
          <SiteButton
            label={t("slides.underline")}
            icon="underline"
            on={pick.underline}
            onClick={() => deck.toggle("underline")}
          />
          {color("textColor", "textColor", pick.color, (value) =>
            deck.setColor(value ?? "#000000"),
          )}
          {ALIGNS.map(([side, icon]) => (
            <SiteButton
              key={side}
              label={t(`site.${icon}`)}
              icon={icon}
              on={pick.align === side}
              onClick={() => deck.setAlign(side)}
            />
          ))}
          <SiteButton
            label={t("site.blocks.list")}
            icon="listBullet"
            on={pick.bullet}
            onClick={() => deck.toggleBullet()}
          />
          <span className={bar.line} />
        </>
      )}
      {pick?.kind === "table" &&
        TABLE_TOOLS.map(([kind, icon]) => (
          <SiteButton
            key={kind}
            label={t(`slides.tables.${kind}`)}
            icon={icon}
            onClick={() => deck.table(kind)}
          />
        ))}
      {filled &&
        color("fill", "fillColor", pick.fill, (value) => deck.setFill(value))}
      {lined &&
        color("stroke", "border", pick.stroke, (value) =>
          deck.setStroke(value),
        )}
      {pick ? (
        <>
          <SiteButton
            label={t("slides.toFront")}
            icon="toFront"
            onClick={() => deck.order("front")}
          />
          <SiteButton
            label={t("slides.toBack")}
            icon="toBack"
            onClick={() => deck.order("back")}
          />
          {menu("arrange", EDGES, (edge) => deck.alignTo(edge))}
          {(pick.count > 1 || pick.kind === "group") && (
            <SiteButton
              label={t(pick.count > 1 ? "slides.group" : "slides.ungroup")}
              icon="group"
              on={pick.count === 1}
              onClick={() => deck.toggleGroup()}
            />
          )}
          <SiteButton
            label={t("site.copy")}
            icon="copy"
            onClick={() => deck.duplicate()}
          />
          <SiteButton
            label={t("site.remove")}
            icon="trash"
            onClick={() => deck.remove()}
          />
        </>
      ) : (
        color("background", "fillColor", undefined, (value) =>
          deck.setBackground(value),
        )
      )}
      <span className={bar.spacer} />
      <SiteButton label={t("slides.show")} icon="play" onClick={onShow} />
    </div>
  );
};

export default DeckTools;
