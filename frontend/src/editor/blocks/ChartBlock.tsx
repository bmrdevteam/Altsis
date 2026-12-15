import React from "react";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import { ChartBlockData } from "../types";
import { sampleChartData, withChartDefaults } from "../functions/chartData";
import ChartView from "../chart/ChartView";

type Props = { blockId: string; index: number };

/**
 * Chart in the editor. There is no student here, so it draws placeholder
 * numbers in the chosen shape; documents draw the real data.
 */
const ChartBlock = (props: Props) => {
  const block = useEditorStore((s) => s.blocks[props.index]);
  if (!block) return null;

  const config = withChartDefaults(block.data as Partial<ChartBlockData>);
  const ready =
    !!config.source &&
    !!config.categoryField &&
    config.series.some((s) => s.field);

  return (
    <div className={style.chart_block}>
      <ChartView data={sampleChartData(config)} config={config} />
      <div className={style.chart_note}>
        {ready
          ? "예시 숫자입니다. 문서에서는 학생의 실제 데이터로 그려집니다."
          : "블록을 선택하고 오른쪽 그래프 설정에서 데이터를 고르세요."}
      </div>
    </div>
  );
};

export default ChartBlock;
