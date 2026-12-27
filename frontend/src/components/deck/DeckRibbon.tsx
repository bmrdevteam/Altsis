import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Ribbon, { TRibbonTab } from "components/editorRibbon/Ribbon";
import RibbonButton from "components/editorRibbon/RibbonButton";
import RibbonColor from "components/editorRibbon/RibbonColor";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import useRibbonTab from "components/editorRibbon/useRibbonTab";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import SiteButton from "components/sitePage/SiteButton";
import type { DeckController, TDeckState } from "./deckBundle";

/** 새 쪽의 짜임. 엔진의 이름 그대로 */
const LAYOUTS = ["titleSlide", "titleContent", "twoContent", "titleOnly", "blank"] as const;
const SHAPES = ["rect", "roundRect", "ellipse", "triangle", "rightArrow", "wedgeRoundRectCallout", "star5", "line", "lineArrow"] as const;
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
  /** 없으면 그림 찾기를 쓸 수 없는 학교다 */
  onFindImage?: () => void;
  onShow: () => void;
  /** 「스타일」 단추 */
  looks?: ReactNode;
  /** 왼쪽 쪽 목록을 보이는가 */
  pages: boolean;
  onPages: () => void;
};
type TColorKind = "textColor" | "fill" | "stroke" | "background";

/** 고른 것의 탭. 고른 것이 없으면 null */
const contextOf = ({ pick }: TDeckState) => {
  if (!pick) return null;
  if (pick.kind === "table") return "table";
  return pick.kind === "picture" ? "picture" : "shape";
};

/** 발표를 고치는 도구 줄 */
const DeckRibbon = ({ state, deck, onImage, onFindImage, onShow, looks, pages, onPages }: Props) => {
  const { t } = useTranslation("editor");
  const host = useRibbonHost();
  const { pick, drawing } = state;
  const context = contextOf(state);
  // 글 상자를 고를 때는 글자 도구가 있는 탭을 그대로 둔다
  const [tab, setTab] = useRibbonTab(context, pick?.kind !== "text");
  const written = pick && ["text", "shape", "table"].includes(pick.kind) ? pick : null;
  const lined = pick && ["text", "shape", "line", "picture"].includes(pick.kind);

  const color = (kind: TColorKind, icon: string, value: string | undefined, onSelect: (value: string | null) => void, off = false) => (
    <RibbonColor key={kind} icon={icon} label={t(`slides.${kind}`)} value={value} onSelect={onSelect} off={off} />
  );
  /** 고르면 바로 하는 목록 */
  const menu = <T extends string>(name: "newPage" | "shape" | "arrange", items: readonly T[], onPick: (item: T) => void) => (
    <select aria-label={t(`slides.${name}`)} value="" onChange={(event) => onPick(event.target.value as T)}>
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
  const line = <span className={ribbon.line} />;
  const show = <RibbonButton icon="play" label={t("slides.show")} onClick={onShow} />;

  const home = (
    <>
      {menu("newPage", LAYOUTS, (layout) => deck.addPage(layout))}
      {line}
      <SiteButton label={t("site.smaller")} icon="minus" off={!written} onClick={() => deck.resizeText(-1)} />
      <span className={ribbon.count}>{written?.size ?? ""}</span>
      <SiteButton label={t("site.bigger")} icon="plus" off={!written} onClick={() => deck.resizeText(1)} />
      <SiteButton label={t("site.bold")} icon="bold" on={!!written?.bold} off={!written} onClick={() => deck.toggle("bold")} />
      <SiteButton label={t("site.italic")} icon="italic" on={!!written?.italic} off={!written} onClick={() => deck.toggle("italic")} />
      <SiteButton label={t("slides.underline")} icon="underline" on={!!written?.underline} off={!written} onClick={() => deck.toggle("underline")} />
      {color("textColor", "textColor", written?.color, (value) => deck.setColor(value ?? "#000000"), !written)}
      {line}
      {ALIGNS.map(([side, icon]) => (
        <SiteButton key={side} label={t(`site.${icon}`)} icon={icon} on={written?.align === side} off={!written} onClick={() => deck.setAlign(side)} />
      ))}
      <SiteButton label={t("site.blocks.list")} icon="listBullet" on={!!written?.bullet} off={!written} onClick={() => deck.toggleBullet()} />
    </>
  );
  const insert = (
    <>
      <RibbonButton icon="text" label={t("slides.textBox")} on={drawing === "textbox"} onClick={() => deck.draw(drawing === "textbox" ? null : "textbox")} />
      {menu("shape", SHAPES, (shape) => deck.draw(shape))}
      <RibbonButton icon="table" label={t("site.blocks.table")} onClick={() => deck.addTable(TABLE_SIZE, TABLE_SIZE)} />
      <RibbonButton icon="image" label={t("site.image")} onClick={onImage} />
      {onFindImage && <RibbonButton icon="search" label={t("slides.findImage")} onClick={onFindImage} />}
    </>
  );
  const picked = pick && (
    <>
      {pick.kind === "table" &&
        TABLE_TOOLS.map(([kind, icon]) => (
          <SiteButton key={kind} label={t(`slides.tables.${kind}`)} icon={icon} onClick={() => deck.table(kind)} />
        ))}
      {written && color("fill", "fillColor", written.fill, (value) => deck.setFill(value))}
      {lined && color("stroke", "border", pick.stroke, (value) => deck.setStroke(value))}
      {line}
      <SiteButton label={t("slides.toFront")} icon="toFront" onClick={() => deck.order("front")} />
      <SiteButton label={t("slides.toBack")} icon="toBack" onClick={() => deck.order("back")} />
      {menu("arrange", EDGES, (edge) => deck.alignTo(edge))}
      {(pick.count > 1 || pick.kind === "group") && (
        <SiteButton label={t(pick.count > 1 ? "slides.group" : "slides.ungroup")} icon="group" on={pick.count === 1} onClick={() => deck.toggleGroup()} />
      )}
      {line}
      <SiteButton label={t("site.copy")} icon="copy" onClick={() => deck.duplicate()} />
      <SiteButton label={t("site.remove")} icon="trash" onClick={() => deck.remove()} />
    </>
  );

  const tabs: TRibbonTab[] = [
    { id: "home", label: t("ribbon.home"), tools: home },
    { id: "insert", label: t("ribbon.insert"), tools: insert },
    {
      id: "design",
      label: t("ribbon.design"),
      tools: (
        <>
          {looks}
          {color("background", "fillColor", undefined, (value) => deck.setBackground(value))}
        </>
      ),
    },
    {
      id: "view",
      label: t("ribbon.view"),
      tools: (
        <>
          {show}
          <RibbonButton icon="listNumber" label={t("slides.pages")} on={pages} onClick={onPages} />
        </>
      ),
    },
    ...(host.file ? [{ id: "file", label: t("ribbon.file"), tools: host.file }] : []),
    ...(context ? [{ id: context, label: t(context === "table" ? "c.table" : context === "picture" ? "site.image" : "slides.shape"), tools: picked, context: true }] : []),
  ];

  return (
    <div data-keep-edit>
      <Ribbon
        tabs={tabs}
        tab={tab}
        onTab={setTab}
        undo={{ can: state.canUndo, run: () => deck.undo() }}
        redo={{ can: state.canRedo, run: () => deck.redo() }}
        trail={show}
      />
    </div>
  );
};

export default DeckRibbon;
