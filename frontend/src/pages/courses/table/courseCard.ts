/**
 * 휴대폰의 수업 카드: 어느 열이 카드의 어디에 놓이는지 한곳에서 정한다.
 * 표로 두면 이름만 보이고 시간·교사·학점이 화면 밖에 있어, 옆으로 밀어야 수업을 고를 수 있었다.
 * @module pages/courses/table/courseCard
 */
import i18n from "i18n";
import { TTableHeader } from "components/tableV2/Table";

const filled = (value: unknown) => value !== undefined && value !== null && value !== "";

export const toCourseCard = (column: TTableHeader): TTableHeader => {
  switch (column.key) {
    case "tableRowIndex": // 번호는 카드에 없다
    case "userName": // 개설자는 대개 교사와 같다
    case "evaluationTodo": // 평가 상태는 수업을 열면 보인다
      return column;
    case "classTitle":
      return { ...column, card: "title" };
    case "point":
      return { ...column, card: "sub", cardText: (row) => (filled(row.point) ? i18n.t("courses:card.point", { v: row.point }) : "") };
    case "count_limit":
      return { ...column, card: "sub", cardText: (row) => (filled(row.count_limit) ? i18n.t("courses:card.count", { v: row.count_limit }) : "") };
    default:
      if (column.type === "status") return { ...column, card: "badge" };
      if (column.type === "button") return { ...column, card: "action" };
      return { ...column, card: "sub" };
  }
};
