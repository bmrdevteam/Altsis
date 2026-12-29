import _ from "lodash";

/**
 * 학기 「다운로드」 파일에 담는 것. 설정만 담고 사람은 담지 않는다.
 * 올리는 쪽(backend controllers/seasons.js의 copyFromData)이 읽는 칸이 전부이며, 등록된 사람·권한 예외·AI 참고 자료는 그쪽도 버린다.
 * 적힌 칸만 옮기므로, 학기에 새 칸이 생겨도 모르는 사이에 파일로 나가지 않는다.
 */
const PLAIN = ["schoolName", "year", "term", "period", "minCredit", "maxCredit", "classrooms", "subjects", "formEvaluation"];
const PERMISSIONS = ["permissionSyllabusV2", "permissionEnrollmentV2", "permissionEvaluationV2"];
/** 고른 양식의 사본. 만든 사람은 뺀다. */
const FORMS = ["formTimetable", "formSyllabus"];

const pickEach = (season: Record<string, any>, names: string[], keys: string[]) =>
  Object.fromEntries(names.filter((name) => season[name]).map((name) => [name, _.pick(season[name], keys)]));

export const seasonFileOf = (season: Record<string, any>) => ({
  ..._.pick(season, PLAIN),
  ...pickEach(season, PERMISSIONS, ["teacher", "student"]),
  ...pickEach(season, FORMS, ["_id", "type", "title", "data"]),
  ...pickEach(season, ["aiSettings"], ["enabled", "permission", "guidelines"]),
});
