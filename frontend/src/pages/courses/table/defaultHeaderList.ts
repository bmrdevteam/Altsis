import i18n from "i18n";
import { TTableHeader } from "components/tableV2/Table";

/** 수업 표의 기본 열. 이름은 그릴 때 사전에서 찾는다. */
export const defaultHeaderList = (): TTableHeader[] => [
  {
    text: i18n.t("courses:meta.time"),
    key: "timeText",
    type: "text",
    textAlign: "center",
    wordBreak: "keep-all",
    width: "120px",
  },
  {
    text: i18n.t("courses:meta.classroom"),
    key: "classroom",
    type: "text",
    textAlign: "center",
    whiteSpace: "pre",
    width: "80px",
  },

  {
    text: i18n.t("courses:meta.point"),
    key: "point",
    type: "text",
    textAlign: "center",
    whiteSpace: "pre",
    width: "60px",
  },
  {
    text: i18n.t("courses:meta.countLimit"),
    key: "count_limit",
    type: "text",
    textAlign: "center",
    whiteSpace: "pre",
    width: "80px",
  },
  {
    text: i18n.t("courses:meta.owner"),
    key: "userName",
    type: "text",
    textAlign: "center",
    wordBreak: "keep-all",
    width: "80px",
  },
  {
    text: i18n.t("courses:meta.teacher"),
    key: "mentorText",
    type: "text",
    textAlign: "center",
    wordBreak: "keep-all",
    width: "80px",
  },
];
