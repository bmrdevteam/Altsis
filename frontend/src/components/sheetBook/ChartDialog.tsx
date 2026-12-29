import { useState } from "react";
import { useTranslation } from "react-i18next";
import dialog from "components/editorRibbon/dialog.module.scss";
import Popup from "components/popup/Popup";
import { rangeName, rangeOfName, TBookRange, TChartKind, TChartSource } from "./book";
import { CHART_KINDS, isByRow, rangeText } from "./chart";
import SheetChart from "./SheetChart";
import type { TSheetTools } from "./sheetTools";
import style from "./sheetBook.module.scss";

type Props = { tools: Pick<TSheetTools, "pickedChart" | "chartRange" | "chartRefs" | "chartPreview" | "putChart">; onClose: () => void };

/** 가장 큰 자료 범위. 열 이름을 잘못 적었을 때 화면이 멈추지 않게 한다 */
const MAX_CELLS = 20000;
const readRange = (text: string): TBookRange | null => {
  const range = rangeOfName(text);
  if (!range || range.startRow < 0 || range.endRow < range.startRow || range.endColumn < range.startColumn) return null;
  return (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1) <= MAX_CELLS ? range : null;
};

/** 차트를 만들거나 고치는 창. 고르는 대로 아래에 그려 보인다 */
const ChartDialog = ({ tools, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [source, setSource] = useState<TChartSource>(() => tools.pickedChart() ?? { kind: "bar", title: "", ...tools.chartRefs(tools.chartRange()) });
  const [range, setRange] = useState(() => rangeText(source) || rangeName(tools.chartRange()));
  const found = readRange(range);
  const byRow = isByRow(source);

  /** 자료 칸을 다시 정한다. 파일에서 온 계열 색은 새 계열에 맞지 않아 뺀다 */
  const point = (to: TBookRange, across?: boolean) => {
    const { categories, series, ...rest } = source;
    setSource({ ...rest, ...tools.chartRefs(to, source.sheet, across) });
  };

  return (
    <Popup
      title={t("slides.chart")}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "560px", width: "100%" }}
      footer={
        <div className={dialog.actions}>
          <button
            type="button"
            data-main
            disabled={!found || !source.series.length}
            onClick={() => {
              void tools.putChart({ ...source, title: source.title.trim() });
              onClose();
            }}
          >
            {t("c.apply")}
          </button>
        </div>
      }
    >
      <div className={dialog.form}>
        <div className={style.chartRow}>
          <select aria-label={t("slides.chartKind")} value={source.kind} onChange={({ target }) => setSource({ ...source, kind: target.value as TChartKind })}>
            {CHART_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`sheet.charts.${kind}`)}
              </option>
            ))}
          </select>
          <input aria-label={t("slides.chartTitle")} placeholder={t("slides.chartTitle")} value={source.title} onChange={({ target }) => setSource({ ...source, title: target.value })} />
        </div>
        <div className={style.chartRow}>
          <input
            aria-label={t("sheet.chartRange")}
            title={t("sheet.chartRange")}
            value={range}
            aria-invalid={!found}
            onChange={({ target }) => {
              setRange(target.value);
              const next = readRange(target.value);
              if (next) point(next);
            }}
          />
          <label>
            <input type="checkbox" checked={byRow} disabled={!found} onChange={({ target }) => found && point(found, target.checked)} />
            {t("sheet.chartByRow")}
          </label>
        </div>
        <div className={style.preview}>
          <SheetChart kind={source.kind} title={source.title} data={tools.chartPreview(source)} width={480} height={270} />
        </div>
      </div>
    </Popup>
  );
};

export default ChartDialog;
