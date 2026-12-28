import { useState } from "react";
import { useTranslation } from "react-i18next";
import dialog from "components/editorRibbon/dialog.module.scss";
import Popup from "components/popup/Popup";
import { chartOf, gridOf, pasteInto, TGrid } from "./chartGrid";
import type { TChartData, TChartKind } from "./deckBundle";
import style from "./deckDialogs.module.scss";

const KINDS: TChartKind[] = ["bar", "barStacked", "line", "area", "pie", "doughnut"];

type Props = {
  /** 고치는 차트. 없으면 새로 만든다 */
  chart: TChartData | null;
  onPick: (chart: TChartData) => void;
  onClose: () => void;
};

/** 차트의 종류와 자료를 적는 창 */
const DeckChartDialog = ({ chart, onPick, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [kind, setKind] = useState<TChartKind>(chart?.kind ?? "bar");
  const [title, setTitle] = useState(chart?.title ?? "");
  const [grid, setGrid] = useState<TGrid>(() =>
    chart
      ? gridOf(chart)
      : gridOf({
          categories: [1, 2, 3].map((n) => t("slides.chartItem", { n })),
          series: [{ name: t("slides.chartSeries", { n: 1 }), values: [3, 5, 4] }],
        }),
  );
  const made = chartOf(grid);
  const write = (row: number, col: number, value: string) => setGrid(grid.map((line, r) => (r === row ? line.map((cell, c) => (c === col ? value : cell)) : line)));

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
            disabled={!made}
            onClick={() => {
              if (made) onPick({ kind, title: title.trim(), ...made });
              onClose();
            }}
          >
            {t("c.apply")}
          </button>
        </div>
      }
    >
      <div className={dialog.form}>
        <div className={style.pair}>
          <select aria-label={t("slides.chartKind")} value={kind} onChange={(event) => setKind(event.target.value as TChartKind)}>
            {KINDS.map((one) => (
              <option key={one} value={one}>
                {t(`slides.charts.${one as "bar"}`)}
              </option>
            ))}
          </select>
          <input aria-label={t("slides.chartTitle")} placeholder={t("slides.chartTitle")} value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className={style.grid}>
          <table>
            <tbody>
              {grid.map((line, row) => (
                <tr key={row}>
                  {line.map((cell, col) => (
                    <td key={col}>
                      {(row > 0 || col > 0) && (
                        <input
                          aria-label={t("table.cellAria", { row: row + 1, col: col + 1 })}
                          value={cell}
                          inputMode={row && col ? "decimal" : undefined}
                          onChange={(event) => write(row, col, event.target.value)}
                          onPaste={(event) => {
                            const text = event.clipboardData.getData("text/plain");
                            if (!/[\t\n]/.test(text)) return;
                            event.preventDefault();
                            setGrid(pasteInto(grid, row, col, text));
                          }}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={dialog.adds}>
          <button type="button" onClick={() => setGrid([...grid, grid[0].map(() => "")])}>
            + {t("slides.chartRow")}
          </button>
          <button type="button" onClick={() => setGrid(grid.map((line, row) => [...line, row ? "" : t("slides.chartSeries", { n: line.length })]))}>
            + {t("slides.chartColumn")}
          </button>
        </div>
      </div>
    </Popup>
  );
};

export default DeckChartDialog;
