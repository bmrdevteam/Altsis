/** 수업을 만들거나 고치기 전에 기본 칸을 본다. 빈 칸은 하나씩이 아니라 한 번에 알린다. 문제가 없으면 "". */
import i18n from "i18n";

type Draft = {
  /** 학기에 정한 교과 이름들. 없는 학기는 교과를 묻지 않는다 */
  subjectLabels?: string[];
  subject?: string[];
  title: string;
  teachers: unknown[];
  time: unknown[];
  point: string;
  limit: string;
};

const isCount = (text: string) => Number.isInteger(Number(text)) && Number(text) >= 0;

export const courseDraftProblem = ({ subjectLabels = [], subject = [], title, teachers, time, point, limit }: Draft): string => {
  const missing = [
    ...subjectLabels.filter((_label, i) => !subject[i]),
    !title.trim() && i18n.t("courses:meta.classTitle"),
    teachers.length === 0 && i18n.t("courses:meta.teacher"),
    time.length === 0 && i18n.t("courses:meta.time"),
  ].filter(Boolean);
  if (missing.length > 0) return i18n.t("courses:draft.missing", { names: missing.join(", ") });
  if (!isCount(point)) return i18n.t("courses:draft.badPoint");
  if (!isCount(limit)) return i18n.t("courses:draft.badLimit");
  return "";
};
