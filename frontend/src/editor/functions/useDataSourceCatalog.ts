import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import _ from "lodash";
import useAPIv2 from "hooks/useAPIv2";
import useSubjectItemsAPI from "hooks/useSubjectItemsAPI";
import { NO_ITEMS, subjectItemKey } from "utils/subjectItems";
import { zipSeasonsFormEvaluation } from "functions/docs";
import { TSchool } from "types/schools";

export interface DataSourceCatalog {
  schools: TSchool[];
  /** formArchive per school._id, without file fields */
  archiveData: Record<string, any[]>;
  /** zipSeasonsFormEvaluation per school._id */
  evaluationData: Record<string, any>;
}

/**
 * Schools with their archive items and evaluation fields: what a form can
 * read data from (table repeat, chart source).
 */
export function useDataSourceCatalog(): DataSourceCatalog {
  const { SchoolAPI, SeasonAPI } = useAPIv2();
  const { RSubjectItems } = useSubjectItemsAPI();
  const [schools, setSchools] = useState<TSchool[]>([]);
  const [archiveData, setArchiveData] = useState<Record<string, any[]>>({});
  const [evaluationData, setEvaluationData] = useState<Record<string, any>>({});

  useEffect(() => {
    const alive = { current: true };
    SchoolAPI.RSchools().then(({ schools }) => {
      if (!alive.current) return;
      for (const school of schools) {
        const formArchive = school.formArchive.map((item) => ({
          ...item,
          fields: _.filter(item.fields, (field) => field.type !== "file"),
        }));
        setArchiveData((prev) => ({ ...prev, [school._id]: formArchive }));
        Promise.all([
          SeasonAPI.RSeasons({ query: { school: school._id } }),
          RSubjectItems(school._id).catch(() => NO_ITEMS), // 관리하지 않는 학교의 항목은 받을 수 없다
        ]).then(([{ seasons }, items]) => {
          if (!alive.current) return;
          const zipped = zipSeasonsFormEvaluation(seasons);
          setEvaluationData((prev) => ({
            ...prev,
            [school._id]: {
              ...zipped,
              // 교과목 이름마다 그 항목(`과목/영어`)도 고를 수 있게 한다
              subjectLabels: zipped.subjectLabels.flatMap((label) => [label, ...items.labels.map((item) => subjectItemKey(label, item))]),
              hasSubjectItems: items.labels.length > 0,
            },
          }));
        }).catch(() => {});
      }
      setSchools(schools);
    }).catch(() => {}); // 학교가 없는 사람(소유자)이 템플릿의 사본을 고칠 때는 고를 자료가 없다
    return () => {
      alive.current = false;
    };
    // Load once per mount; the API object is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return useMemo(
    () => ({ schools, archiveData, evaluationData }),
    [schools, archiveData, evaluationData]
  );
}

/** Data sources a chart (or table repeat) can read from, with labels. */
export function listDataSources(
  catalog: DataSourceCatalog
): { value: string; label: string }[] {
  const sources: { value: string; label: string }[] = [];
  for (const s of catalog.schools) {
    sources.push({
      value: `${s.schoolId}//evaluation`,
      label: i18n.t("editor:data.evaluationOf", { school: s.schoolName }),
    });
    for (const archive of catalog.archiveData[s._id] ?? []) {
      sources.push({
        value: `${s.schoolId}//archive//${archive.label}`,
        label: `${s.schoolName} - ${archive.label}`,
      });
    }
  }
  return sources;
}
