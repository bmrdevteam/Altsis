import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Ribbon, { TRibbonTab } from "components/editorRibbon/Ribbon";
import RibbonButton from "components/editorRibbon/RibbonButton";
import RibbonColor from "components/editorRibbon/RibbonColor";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import useRibbonTab from "components/editorRibbon/useRibbonTab";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import SiteButton from "components/sitePage/SiteButton";
import type { DeckController, TDeckState, TTurn } from "./deckBundle";
import { DECK_FONTS } from "utils/deckFonts";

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
/** 줄 간격(%) */
const SPACINGS = [100, 115, 150, 200, 250];
const TURNS: TTurn[] = ["none", "fade", "push", "wipe"];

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
  noting: boolean;
  onNotes: () => void;
  /** 창을 연다: 링크, 차트의 자료, 그림 자르기 */
  onAsk: (what: "link" | "chart" | "crop") => void;
};
type TColorKind = "textColor" | "fill" | "stroke" | "background";

const CONTEXT_LABELS = { table: "c.table", picture: "site.image", chart: "slides.chart", shape: "slides.shape" } as const;

/** 고른 것의 탭. 고른 것이 없으면 null */
const contextOf = ({ pick }: TDeckState) => {
  if (!pick) return null;
  return pick.kind === "table" || pick.kind === "picture" || pick.kind === "chart" ? pick.kind : "shape";
};

/** 발표를 고치는 도구 줄 */
const DeckRibbon = ({ state, deck, onImage, onFindImage, onShow, looks, pages, onPages, noting, onNotes, onAsk }: Props) => {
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
      <select
        aria-label={t("tb.font")}
        title={t("tb.font")}
        value={written?.font ?? ""}
        disabled={!written}
        onChange={(event) => deck.setFont(event.target.value)}
      >
        {(DECK_FONTS.includes(written?.font ?? "") ? DECK_FONTS : [written?.font ?? "", ...DECK_FONTS]).map((font) => (
          <option key={font}>{font}</option>
        ))}
      </select>
      <SiteButton label={t("site.smaller")} icon="minus" off={!written} onClick={() => deck.resizeText(-1)} />
      <span className={ribbon.count}>{written?.size ?? ""}</span>
      <SiteButton label={t("site.bigger")} icon="plus" off={!written} onClick={() => deck.resizeText(1)} />
      <SiteButton label={t("site.bold")} icon="bold" on={!!written?.bold} off={!written} onClick={() => deck.toggle("bold")} />
      <SiteButton label={t("site.italic")} icon="italic" on={!!written?.italic} off={!written} onClick={() => deck.toggle("italic")} />
      <SiteButton label={t("slides.underline")} icon="underline" on={!!written?.underline} off={!written} onClick={() => deck.toggle("underline")} />
      <SiteButton label={t("c.strike")} icon="strikethrough" on={!!written?.strike} off={!written} onClick={() => deck.toggle("strike")} />
      {color("textColor", "textColor", written?.color, (value) => deck.setColor(value ?? "#000000"), !written)}
      {line}
      {ALIGNS.map(([side, icon]) => (
        <SiteButton key={side} label={t(`site.${icon}`)} icon={icon} on={written?.align === side} off={!written} onClick={() => deck.setAlign(side)} />
      ))}
      <SiteButton label={t("site.blocks.list")} icon="listBullet" on={!!written?.bullet && !written.numbered} off={!written} onClick={() => deck.toggleBullet()} />
      <SiteButton label={t("c.ordered")} icon="listNumber" on={!!written?.numbered} off={!written} onClick={() => deck.toggleBullet("number")} />
      <select aria-label={t("tb.lineHeight")} value="" disabled={!written} onChange={(event) => deck.setLineSpacing(Number(event.target.value))}>
        <option value="" hidden>
          {t("tb.lineHeight")}
        </option>
        {SPACINGS.map((spacing) => (
          <option key={spacing} value={spacing}>
            {spacing / 100}
          </option>
        ))}
      </select>
    </>
  );
  const insert = (
    <>
      <RibbonButton icon="text" label={t("slides.textBox")} on={drawing === "textbox"} onClick={() => deck.draw(drawing === "textbox" ? null : "textbox")} />
      {menu("shape", SHAPES, (shape) => deck.draw(shape))}
      <RibbonButton icon="table" label={t("site.blocks.table")} onClick={() => deck.addTable(TABLE_SIZE, TABLE_SIZE)} />
      <RibbonButton icon="image" label={t("site.image")} onClick={onImage} />
      {onFindImage && <RibbonButton icon="search" label={t("slides.findImage")} onClick={onFindImage} />}
      <RibbonButton icon="chart" label={t("slides.chart")} onClick={() => onAsk("chart")} />
      {line}
      <RibbonButton icon="pageNumber" label={t("slides.pageNumbers")} on={deck.isNumbered()} onClick={() => deck.togglePageNumbers()} />
    </>
  );
  const picked = pick && (
    <>
      {pick.kind === "table" &&
        TABLE_TOOLS.map(([kind, icon]) => (
          <SiteButton key={kind} label={t(`slides.tables.${kind}`)} icon={icon} onClick={() => deck.table(kind)} />
        ))}
      {pick.kind === "table" && (
        <SiteButton label={t(pick.merge === "split" ? "slides.tables.split" : "slides.tables.merge")} icon="tableMergeHorizontal" on={pick.merge === "split"} off={!pick.merge} onClick={() => deck.mergeCells()} />
      )}
      {pick.kind === "chart" && <RibbonButton icon="edit" label={t("slides.chartEdit")} off={!deck.chart()} onClick={() => onAsk("chart")} />}
      {pick.kind === "picture" && (
        <>
          <RibbonButton icon="crop" label={t("crop.name")} off={!deck.cropping()} onClick={() => onAsk("crop")} />
          <RibbonButton icon="image" label={t("site.changeImage")} off={pick.count > 1} onClick={onImage} />
        </>
      )}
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
      <SiteButton label={t("site.link")} icon="link" on={!!deck.link()} onClick={() => onAsk("link")} />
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
          {line}
          <span className={ribbon.note}>{t("slides.turn")}</span>
          <select aria-label={t("slides.turn")} value={deck.turn()} onChange={(event) => deck.setTurn(event.target.value as TTurn)}>
            {TURNS.map((turn) => (
              <option key={turn} value={turn}>
                {t(`slides.turns.${turn}`)}
              </option>
            ))}
          </select>
          <RibbonButton icon="copy" label={t("slides.turnAll")} onClick={() => deck.setTurn(deck.turn(), true)} />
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
          <RibbonButton icon="text" label={t("slides.notes")} on={noting} onClick={onNotes} />
        </>
      ),
    },
    ...(host.file ? [{ id: "file", label: t("ribbon.file"), tools: host.file }] : []),
    ...(context ? [{ id: context, label: t(CONTEXT_LABELS[context]), tools: picked, context: true }] : []),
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
