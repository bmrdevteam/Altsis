/**
 * 양식 초안이 연결할 수 있는 학교 자료 목록(카탈로그). formDraft.js에서 나눴다. No DB.
 */
import { subjectItemKey } from "../utils/subjectItems.js";
import { issueLocation, signLocation } from "./docIssueInfo.js";
import { STUDENT_NAMES, studentLocation } from "./docStudentInfo.js";

/** 발급 정보 칸을 모델이 고를 수 있게 적는 이름. */
const ISSUE_NAMES = Object.freeze({
  no: "문서번호",
  date: "날짜, 예: 2026년 12월 29일",
  dateDot: "날짜, 예: 2026. 12. 29.",
  dateEn: "날짜, 예: December 29, 2026",
  year: "날짜의 연도",
  month: "날짜의 월",
  day: "날짜의 일",
});

const evaluationLocationsForSchool = (schoolId, seasons, itemLabels) => {
  const locations = [
    `${schoolId}//evaluation//학년도`,
    `${schoolId}//evaluation//학년`,
  ];
  const subjectLabels = new Set();
  const yearFields = new Set();
  const termFields = new Map();
  for (const season of Array.isArray(seasons) ? seasons : []) {
    for (const lb of season?.subjects?.label || []) {
      if (lb) subjectLabels.add(String(lb));
    }
    const term = String(season?.term || "").trim();
    if (term && !termFields.has(term)) termFields.set(term, new Set());
    for (const ev of season?.formEvaluation || []) {
      const label = String(ev?.label || "").trim();
      if (!label) continue;
      if (ev.combineBy === "year") yearFields.add(label);
      else if (term) termFields.get(term).add(label);
    }
  }
  for (const lb of subjectLabels) {
    locations.push(`${schoolId}//evaluation//${lb}`);
    for (const item of itemLabels) locations.push(`${schoolId}//evaluation//${subjectItemKey(lb, item)}`);
  }
  for (const label of yearFields) {
    locations.push(`${schoolId}//evaluation//연도별/${label}`);
  }
  const terms = [...termFields.keys()].sort();
  for (const term of terms) {
    locations.push(`${schoolId}//evaluation//${term}/단위수`);
    for (const label of termFields.get(term) || []) {
      locations.push(`${schoolId}//evaluation//${term}/${label}`);
    }
  }
  return { locations, terms };
};

/**
 * @param {object} school
 * @param {object[]} [seasons]
 * @param {string[]} [signLabels] 학교에 등록된 서명 이름(발급할 때 붙는다)
 * @param {string[]} [itemLabels] 교과목 항목 이름(「영어」). `과목/영어`로 연결한다
 */
export const buildFormDraftDataCatalog = (school, seasons = [], signLabels = [], itemLabels = []) => {
  const schoolId = String(school?.schoolId || "").trim();
  const schoolName = String(school?.schoolName || schoolId || "학교").trim();
  const studentInfo = schoolId ? Object.entries(STUDENT_NAMES).map(([field, name]) => ({ location: studentLocation(schoolId, field), name })) : [];
  const locations = [];
  const repeatBy = [];
  const issueInfo = schoolId
    ? [
        ...Object.entries(ISSUE_NAMES).map(([field, name]) => ({ location: issueLocation(schoolId, field), name })),
        ...signLabels.map((label) => ({ location: signLocation(schoolId, label), name: `서명 ${label}` })),
      ]
    : [];
  if (schoolId) {
    for (const archive of school?.formArchive || []) {
      const label = String(archive?.label || "").trim();
      if (!label) continue;
      const by = `${schoolId}//archive//${label}`;
      repeatBy.push({ by, label: `${schoolName}-${label}` });
      for (const field of archive?.fields || []) {
        const fieldLabel = String(field?.label || "").trim();
        if (!fieldLabel) continue;
        locations.push(`${schoolId}//archive//${label}//${fieldLabel}`);
        if (field.runningTotal) {
          locations.push(
            `${schoolId}//archive//${label}//${fieldLabel}[누계합산]`
          );
        }
        if (field.total) {
          locations.push(`${schoolId}//archive//${label}//${fieldLabel}[합산]`);
        }
      }
    }
    repeatBy.push({
      by: `${schoolId}//evaluation`,
      label: `${schoolName}-평가`,
    });
    const ev = evaluationLocationsForSchool(schoolId, seasons, itemLabels);
    locations.push(...ev.locations);
  }

  const allLocations = [...locations, ...[...studentInfo, ...issueInfo].map((one) => one.location)];
  const locationSet = new Set(allLocations);
  const repeatSet = new Set(repeatBy.map((r) => r.by));
  const lines = [];
  if (repeatBy.length) {
    lines.push("반복(dataRepeat.by):");
    for (const r of repeatBy) lines.push(`- ${r.by} (${r.label})`);
  }
  if (repeatBy.length) {
    lines.push(
      "그래프(chart) source 는 위 반복 값과 같고, 필드는 그 source 아래 location 의 끝 이름입니다 (예: 학교//evaluation//1쿼터/점수 → source 학교//evaluation, 필드 1쿼터/점수)."
    );
  }
  if (locations.length) {
    lines.push("데이터 location (data 셀 dataText):");
    for (const loc of locations.slice(0, 120)) lines.push(`- ${loc}`);
    if (locations.length > 120) {
      lines.push(`…외 ${locations.length - 120}개`);
    }
  }
  if (studentInfo.length) {
    lines.push("학생 정보 location (학교가 적지 않아도 채워지는 값, data 셀 dataText):");
    for (const one of studentInfo) lines.push(`- ${one.location} (${one.name})`);
  }
  if (issueInfo.length) {
    lines.push("발급 정보 location (발급할 때 채워지는 날짜·번호·서명, data 셀 dataText):");
    for (const one of issueInfo) lines.push(`- ${one.location} (${one.name})`);
  }
  return {
    schoolId,
    schoolName,
    locations: allLocations,
    repeatBy,
    allowedLocations: locationSet,
    allowedRepeatBy: repeatSet,
    catalogText: lines.join("\n") || "(연결 가능한 내부 데이터 없음)",
  };
};
