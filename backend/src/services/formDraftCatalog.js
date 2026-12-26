/**
 * 양식 초안이 연결할 수 있는 학교 자료 목록(카탈로그). formDraft.js에서 나눴다. No DB.
 */

const evaluationLocationsForSchool = (schoolId, seasons) => {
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

export const buildFormDraftDataCatalog = (school, seasons = []) => {
  const schoolId = String(school?.schoolId || "").trim();
  const schoolName = String(school?.schoolName || schoolId || "학교").trim();
  const locations = [];
  const repeatBy = [];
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
    const ev = evaluationLocationsForSchool(schoolId, seasons);
    locations.push(...ev.locations);
  }

  const locationSet = new Set(locations);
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
  return {
    schoolId,
    schoolName,
    locations,
    repeatBy,
    allowedLocations: locationSet,
    allowedRepeatBy: repeatSet,
    catalogText: lines.join("\n") || "(연결 가능한 내부 데이터 없음)",
  };
};
