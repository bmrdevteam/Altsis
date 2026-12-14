import React, { useMemo } from "react";
import style from "../../editor.module.scss";
import { ChartBlockData } from "../../types";
import {
  buildChartData,
  getChartRows,
  withChartDefaults,
} from "../../functions/chartData";
import ChartView from "../../chart/ChartView";

type Props = { blockData: any; dbData?: any };

/** Chart in a document, drawn from the student's data (dbData). */
const ParsedChartBlock = ({ blockData, dbData }: Props) => {
  const config = withChartDefaults(blockData?.data as Partial<ChartBlockData>);
  const data = useMemo(
    () => buildChartData(getChartRows(dbData, config.source), config),
    // config is rebuilt each render; its stored data is the real input
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dbData, blockData?.data]
  );

  return (
    <div
      className={style.parsed_block}
      style={{ width: `${config.width ?? 100}%` }}
    >
      <div style={{ width: "100%" }}>
        <ChartView data={data} config={config} />
      </div>
    </div>
  );
};

export default ParsedChartBlock;
