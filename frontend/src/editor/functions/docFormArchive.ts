import _ from "lodash";

/**
 * 표 블록이 누계·합산을 그릴 때 읽는 기록 양식.
 * 문서 자료가 함께 실어 온 양식(서버 services/docData.js의 formArchive)을 먼저 쓴다.
 * 발급본은 발급 때의 양식으로 그려져, 학교 기록 양식이 나중에 바뀌어도 모습이 같다.
 * 자료에 없으면(예전 자료·편집기 미리 보기) 지금 학교 양식을 쓴다.
 *
 * @param dbData 렌더러 자료 `{ [schoolId]: { archive, evaluation, formArchive } }`
 * @param repeatBy 표 반복 경로 "schoolId//archive//항목"
 * @param currentSchool 지금 학교(useAuth)
 */
export const docFormArchive = (dbData: unknown, repeatBy: string | undefined, currentSchool: any): any[] => {
  const schoolKey = String(repeatBy || "").split("//")[0];
  const carried = schoolKey ? _.get(dbData, [schoolKey, "formArchive"]) : undefined;
  if (Array.isArray(carried)) return carried;
  return Array.isArray(currentSchool?.formArchive) ? currentSchool.formArchive : [];
};
