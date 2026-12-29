import _ from "lodash";
import type { TSubjectItemEmpty } from "editor/types/dataConnection";

/**
 * 비어 있는 교과목 항목(`과목/영어`)을 문서에 어떻게 그릴지: 원래 이름(처음 값) 또는 빈칸.
 * 표 블록의 `subjectItemEmpty`에 담긴다. 항목과 원래 이름의 짝은 서버가 자료에 실어 온다(subjectItemBases).
 */
type Row = Record<string, any>;

/** @param repeatBy 표 반복·그래프 자료 경로 "schoolId//evaluation" */
export const fillSubjectItems = <T extends Row>(rows: T[], dbData: unknown, repeatBy: string | undefined, empty?: TSubjectItemEmpty): T[] => {
  const [school, kind] = String(repeatBy || "").split("//");
  const bases = kind === "evaluation" ? _.get(dbData, [school, "subjectItemBases"]) : undefined;
  if (!bases || empty === "blank") return rows;
  const pairs = Object.entries(bases as Record<string, string>);
  // 빈 글자만 채운다. CELL 필터가 비운 칸(null)은 그대로 둔다.
  return rows.map((row) => ({ ...row, ...Object.fromEntries(pairs.filter(([key]) => row[key] === "").map(([key, base]) => [key, row[base]])) }));
};
