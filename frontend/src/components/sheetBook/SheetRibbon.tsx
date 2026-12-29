import { ReactNode, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import Ribbon, { TRibbonTab } from "components/editorRibbon/Ribbon";
import RibbonButton from "components/editorRibbon/RibbonButton";
import RibbonColor from "components/editorRibbon/RibbonColor";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import RibbonPopup from "components/editorRibbon/RibbonPopup";
import useRibbonTab from "components/editorRibbon/useRibbonTab";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import SiteButton from "components/sitePage/SiteButton";
import ConditionForm from "./ConditionForm";
import PrintForm from "./PrintForm";
import ValidationForm from "./ValidationForm";
import type { TBorder, TFreeze, TFunction, TSheetState, TSheetTools } from "./sheetTools";
import { SHEET_FONTS } from "./xlsxStyles";

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
const BORDERS: TBorder[] = ["all", "outside", "inside", "top", "bottom", "left", "right", "none"];
const FREEZES: TFreeze[] = ["row", "column", "here", "off"];
const FUNCTIONS: TFunction[] = ["SUM", "AVERAGE", "COUNT", "MAX", "MIN"];
const ZOOMS = [50, 75, 90, 100, 125, 150, 200];
const ALIGNS = [
  [1, "alignLeft"],
  [2, "alignCenter"],
  [3, "alignRight"],
] as const;
/** 표시 형식의 이름과 엑셀의 형식 글 */
const PATTERNS = {
  general: "",
  number: "#,##0",
  decimal: "#,##0.00",
  money: '"₩"#,##0',
  percent: "0%",
  date: "yyyy-mm-dd",
  time: "h:mm",
  text: "@",
} as const;
type TPattern = keyof typeof PATTERNS;
const PATTERN_NAMES = Object.keys(PATTERNS) as TPattern[];

type Props = {
  /** 다 열리기 전에는 null */
  tools: TSheetTools | null;
  /** 「스타일」 단추 */
  looks?: ReactNode;
  onLink: () => void;
  onPicture: () => void;
  onChart: () => void;
};

const useSheetState = (tools: TSheetTools | null): TSheetState | null =>
  useSyncExternalStore(tools?.subscribe ?? (() => () => undefined), () => tools?.getState() ?? null);

/** 시트의 도구 줄 */
const SheetRibbon = ({ tools, looks, onLink, onPicture, onChart }: Props) => {
  const { t } = useTranslation("editor");
  const host = useRibbonHost();
  const state = useSheetState(tools);
  const [tab, setTab] = useRibbonTab(state?.chart ? "chart" : null);
  const line = <span className={ribbon.line} />;

  /** 고르면 바로 하는 목록 */
  const menu = <T extends string>(label: string, items: readonly T[], nameOf: (item: T) => string, onPick: (item: T) => void) => (
    <select aria-label={label} value="" onChange={(event) => onPick(event.target.value as T)}>
      <option value="" hidden>
        {label}
      </option>
      {items.map((item) => (
        <option key={item} value={item}>
          {nameOf(item)}
        </option>
      ))}
    </select>
  );
  /** 지금 값이 보이는 목록. 목록에 없는 값이면 그것도 보인다 */
  const choice = (label: string, value: string, items: string[], onPick: (item: string) => void) => (
    <select aria-label={label} title={label} value={value} onChange={(event) => onPick(event.target.value)}>
      {(items.includes(value) ? items : [value, ...items]).map((item) => (
        <option key={item}>{item}</option>
      ))}
    </select>
  );

  const writing = (tools: TSheetTools, state: TSheetState): TRibbonTab[] => {
    const pattern = PATTERN_NAMES.find((name) => PATTERNS[name] === state.pattern) ?? "";
    const sort = (ascending: boolean) => {
      if (!tools.sort(ascending)) window.alert(t("sheet.sortMerged"));
    };
    const find = <SiteButton label={t("find.find")} icon="search" onClick={tools.find} />;
    return [
      {
        id: "home",
        label: t("ribbon.home"),
        tools: (
          <>
            <SiteButton label={t("sheet.painter")} icon="formatPaint" on={state.painting} onClick={tools.paint} />
            {choice(t("tb.font"), state.font, SHEET_FONTS, tools.font)}
            {choice(t("tb.fontSize"), String(state.size), SIZES.map(String), (size) => tools.size(Number(size)))}
            <SiteButton label={t("c.bold")} icon="bold" on={state.bold} onClick={tools.bold} />
            <SiteButton label={t("c.italic")} icon="italic" on={state.italic} onClick={tools.italic} />
            <SiteButton label={t("slides.underline")} icon="underline" on={state.underline} onClick={tools.underline} />
            <SiteButton label={t("c.strike")} icon="strikethrough" on={state.strike} onClick={tools.strike} />
            <RibbonColor label={t("slides.textColor")} icon="textColor" value={state.ink} onSelect={tools.ink} />
            <RibbonColor label={t("slides.fill")} icon="fillColor" value={state.fill} onSelect={tools.fill} />
            {menu(t("sheet.border"), BORDERS, (kind) => t(`sheet.borders.${kind}`), tools.border)}
            {line}
            {ALIGNS.map(([value, icon]) => (
              <SiteButton key={icon} label={t(`site.${icon}`)} icon={icon} on={state.align === value} onClick={() => tools.align(value)} />
            ))}
            <SiteButton label={t("sheet.wrap")} icon="wrapText" on={state.wrap} onClick={tools.wrap} />
            <SiteButton label={t("sheet.merge")} icon="tableMergeHorizontal" on={state.merged} onClick={tools.merge} />
            {line}
            <select
              aria-label={t("sheet.pattern")}
              title={t("sheet.pattern")}
              value={pattern}
              onChange={({ target: { value } }) => {
                if (value === "more") tools.moreDecimals();
                else if (value === "fewer") tools.fewerDecimals();
                else tools.pattern(PATTERNS[value as TPattern]);
              }}
            >
              <option value="" hidden>
                {t("sheet.patterns.own")}
              </option>
              {PATTERN_NAMES.map((name) => (
                <option key={name} value={name}>
                  {t(`sheet.patterns.${name}`)}
                </option>
              ))}
              <option value="more">{t("sheet.patterns.more")}</option>
              <option value="fewer">{t("sheet.patterns.fewer")}</option>
            </select>
            <SiteButton label={t("sheet.clearFormat")} icon="formatClear" onClick={tools.clearFormat} />
            {line}
            {find}
          </>
        ),
      },
      {
        id: "insert",
        label: t("ribbon.insert"),
        tools: (
          <>
            <RibbonButton icon="tableInsertUp" label={t("table.rowAbove")} onClick={() => tools.insertRow(false)} />
            <RibbonButton icon="tableInsertDown" label={t("table.rowBelow")} onClick={() => tools.insertRow(true)} />
            <RibbonButton icon="tableInsertLeft" label={t("table.colLeft")} onClick={() => tools.insertColumn(false)} />
            <RibbonButton icon="tableInsertRight" label={t("table.colRight")} onClick={() => tools.insertColumn(true)} />
            {line}
            <RibbonButton icon="tableDeleteRow" label={t("table.deleteRow")} onClick={tools.removeRow} />
            <RibbonButton icon="tableDeleteColumn" label={t("table.deleteCol")} onClick={tools.removeColumn} />
            {line}
            <RibbonButton icon="image" label={t("site.image")} onClick={onPicture} />
            <RibbonButton icon="chart" label={t("slides.chart")} onClick={onChart} />
            <RibbonButton icon="link" label={t("site.link")} on={state.linked} onClick={onLink} />
            <RibbonButton icon="note" label={t("sheet.note")} on={state.noted} onClick={tools.note} />
            {line}
            <RibbonButton icon="plus" label={t("mode.sheet")} onClick={tools.insertSheet} />
          </>
        ),
      },
      {
        id: "formula",
        label: t("ribbon.formula"),
        tools: (
          <>
            {FUNCTIONS.map((name) => (
              <RibbonButton key={name} icon="math" label={t(`sheet.functions.${name}`)} title={name} onClick={() => tools.addFunction(name)} />
            ))}
            {line}
            <RibbonButton icon="search" label={t("sheet.moreFunctions")} onClick={tools.moreFunctions} />
          </>
        ),
      },
      {
        id: "data",
        label: t("ribbon.data"),
        tools: (
          <>
            <RibbonButton icon="sortUp" label={t("sheet.sortUp")} onClick={() => sort(true)} />
            <RibbonButton icon="sortDown" label={t("sheet.sortDown")} onClick={() => sort(false)} />
            {line}
            <RibbonButton icon="filter" label={t("sheet.filter")} on={state.filtered} onClick={tools.filter} />
            <RibbonPopup icon="highlightColor" label={t("sheet.condition")} width={260}>
              {(close) => (
                <ConditionForm
                  onAdd={(rule) => {
                    close();
                    tools.addCondition(rule);
                  }}
                  onClear={(all) => {
                    close();
                    tools.clearConditions(all);
                  }}
                />
              )}
            </RibbonPopup>
            <RibbonPopup icon="checklist" label={t("sheet.validation")} width={280} on={state.validated}>
              {(close) => (
                <ValidationForm
                  rule={tools.validation()}
                  onPick={(rule) => {
                    close();
                    void tools.setValidation(rule);
                  }}
                />
              )}
            </RibbonPopup>
          </>
        ),
      },
    ];
  };

  const file = (
    <>
      {host.file}
      {tools && state && (
        <RibbonPopup icon="pageSetup" label={t("sheet.printSetup")} width={260}>
          {() => <PrintForm print={state.print} gridlines={state.gridlines} onChange={tools.setPrint} />}
        </RibbonPopup>
      )}
    </>
  );
  const tabs: TRibbonTab[] = [
    ...(tools && state ? writing(tools, state) : [{ id: "home", label: t("ribbon.home"), tools: <span /> }]),
    ...(looks ? [{ id: "design", label: t("ribbon.design"), tools: looks }] : []),
    ...(tools && state
      ? [
          {
            id: "view",
            label: t("ribbon.view"),
            tools: (
              <>
                {menu(t("sheet.freeze"), state.frozen ? FREEZES : FREEZES.filter((kind) => kind !== "off"), (kind) => t(`sheet.freezes.${kind}`), tools.freeze)}
                <RibbonButton icon="grid" label={t("sheet.gridlines")} on={state.gridlines} onClick={tools.gridlines} />
                {choice(t("sheet.zoom"), `${state.zoom}%`, ZOOMS.map((zoom) => `${zoom}%`), (zoom) => tools.zoom(parseInt(zoom, 10)))}
              </>
            ),
          },
        ]
      : []),
    ...(tools && state?.chart
      ? [
          {
            id: "chart",
            label: t("slides.chart"),
            context: true,
            tools: (
              <>
                <RibbonButton icon="edit" label={t("slides.chartEdit")} onClick={onChart} />
                <RibbonButton icon="trash" label={t("sheet.chartRemove")} onClick={tools.removeChart} />
              </>
            ),
          },
        ]
      : []),
    ...(host.file ? [{ id: "file", label: t("ribbon.file"), tools: file }] : []),
  ];

  return (
    <Ribbon
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      undo={{ can: !!state?.canUndo, run: () => void tools?.undo() }}
      redo={{ can: !!state?.canRedo, run: () => void tools?.redo() }}
    />
  );
};

export default SheetRibbon;
