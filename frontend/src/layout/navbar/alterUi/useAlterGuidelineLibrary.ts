import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { TAlterSkillId } from "contexts/alterContext";
import { TGuidelineItem } from "./types";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

const GUIDELINE_PICKER_SKILLS: TAlterSkillId[] = [
  "syllabus-draft",
  "evaluation-draft",
  "archive-draft",
  "document-draft",
  "document-review",
  "form-response-draft",
  "activity-draft",
  "form-draft",
];

/** 스킬마다 고른 것을 두는 칸 */
const KEY_OF: Partial<Record<TAlterSkillId, keyof GuidelineMap>> = {
  "syllabus-draft": "syllabus",
  "evaluation-draft": "evaluation",
  "archive-draft": "archive",
  "document-draft": "document",
  "document-review": "documentReview",
  "form-response-draft": "formResponse",
  "activity-draft": "activity",
  "form-draft": "form",
};

type GuidelineMap = Record<
  | "syllabus"
  | "evaluation"
  | "archive"
  | "document"
  | "documentReview"
  | "formResponse"
  | "activity"
  | "form",
  TGuidelineItem[]
>;

type SelectedMap = Record<
  | "syllabus"
  | "evaluation"
  | "archive"
  | "document"
  | "documentReview"
  | "documentReviewLearning"
  | "formResponse"
  | "activity"
  | "form",
  string[]
>;

const emptyItems = (): GuidelineMap => ({
  syllabus: [],
  evaluation: [],
  archive: [],
  document: [],
  documentReview: [],
  formResponse: [],
  activity: [],
  form: [],
});

const emptySelected = (): SelectedMap => ({
  syllabus: [],
  evaluation: [],
  archive: [],
  document: [],
  documentReview: [],
  documentReviewLearning: [],
  formResponse: [],
  activity: [],
  form: [],
});

const mapItems = (raw: unknown): TGuidelineItem[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((it: { _id?: string; title?: string; content?: string }) => ({
      _id: String(it._id || ""),
      title: it.title || i18n.t("alter:guide.guideline"),
      content: it.content || "",
    }))
    .filter((it) => it._id);
};

/** chosen: 이 학기에서 사람이 고른 것이면 다 끈 것(빈 목록)도 그대로 둔다. */
export const pickIds = (
  prev: string[],
  allowedItems: TGuidelineItem[],
  defaultIds: string[],
  chosen = false
) => {
  if (chosen && prev.length === 0) return prev;
  if (prev.length > 0) {
    const allowed = new Set(allowedItems.map((it) => it._id));
    const kept = prev.filter((id) => allowed.has(id));
    if (kept.length > 0) return kept;
  }
  return defaultIds;
};

type Params = {
  isOpen: boolean;
  seasonId?: string;
  selectedSkill: TAlterSkillId;
};

/**
 * Alter Skill prep용 학교 라이브러리 지침/학습정보 로드·선택 상태.
 */
const useAlterGuidelineLibrary = ({
  isOpen,
  seasonId,
  selectedSkill,
}: Params) => {
  const [skillSettingsLoading, setSkillSettingsLoading] = useState(false);
  const [items, setItems] = useState<GuidelineMap>(emptyItems);
  const [selected, setSelected] = useState<SelectedMap>(emptySelected);
  const [docReviewLearningItems, setDocReviewLearningItems] = useState<
    TGuidelineItem[]
  >([]);
  const [expandedGuidelineId, setExpandedGuidelineId] = useState<string | null>(
    null
  );

  /** 사람이 골라 둔 칸과 그때의 학기 */
  const chosenIn = useRef<Partial<Record<keyof SelectedMap, string>>>({});
  const setSelectedKey = (key: keyof SelectedMap, next: string[]) => {
    chosenIn.current[key] = seasonId;
    setSelected((prev) => ({ ...prev, [key]: next }));
  };

  useEffect(() => {
    if (!isOpen || !seasonId) return;
    if (!GUIDELINE_PICKER_SKILLS.includes(selectedSkill)) return;

    let cancelled = false;
    (async () => {
      try {
        setSkillSettingsLoading(true);
        const res = await fetch(
          `${alterApiBase()}/alter/skill-settings?season=${encodeURIComponent(
            seasonId
          )}&skill=${encodeURIComponent(selectedSkill)}`,
          { credentials: "include" }
        );
        if (!res.ok) {
          throw new Error(i18n.t("alter:guide.loadFailed"));
        }
        const data = await res.json();
        if (cancelled) return;

        const filtered = mapItems(data.instructionItems);
        const defaults = Array.isArray(data.defaultGuidelineItemIds)
          ? data.defaultGuidelineItemIds.map(String)
          : filtered.map((it) => it._id);

        const apply = (key: keyof GuidelineMap & keyof SelectedMap) => {
          setItems((prev) => ({ ...prev, [key]: filtered }));
          setSelected((prev) => ({
            ...prev,
            [key]: pickIds(prev[key], filtered, defaults, chosenIn.current[key] === seasonId),
          }));
        };

        if (selectedSkill === "syllabus-draft") apply("syllabus");
        else if (selectedSkill === "evaluation-draft") apply("evaluation");
        else if (selectedSkill === "archive-draft") apply("archive");
        else if (selectedSkill === "document-draft") apply("document");
        else if (selectedSkill === "form-response-draft") apply("formResponse");
        else if (selectedSkill === "activity-draft") apply("activity");
        else if (selectedSkill === "form-draft") apply("form");
        else if (selectedSkill === "document-review") {
          apply("documentReview");
          const learning = mapItems(data.learningItems).map((it) => ({
            ...it,
            title: it.title || i18n.t("alter:guide.learning"),
          }));
          const learningDefaults = Array.isArray(data.defaultLearningItemIds)
            ? data.defaultLearningItemIds.map(String)
            : [];
          setDocReviewLearningItems(learning);
          setSelected((prev) => ({
            ...prev,
            documentReviewLearning: pickIds(
              prev.documentReviewLearning,
              learning,
              learningDefaults,
              chosenIn.current.documentReviewLearning === seasonId
            ),
          }));
        }
      } catch {
        if (cancelled) return;
        if (selectedSkill === "syllabus-draft") {
          setItems((p) => ({ ...p, syllabus: [] }));
        } else if (selectedSkill === "evaluation-draft") {
          setItems((p) => ({ ...p, evaluation: [] }));
        } else if (selectedSkill === "archive-draft") {
          setItems((p) => ({ ...p, archive: [] }));
        } else if (selectedSkill === "document-draft") {
          setItems((p) => ({ ...p, document: [] }));
        } else if (selectedSkill === "document-review") {
          setItems((p) => ({ ...p, documentReview: [] }));
          setDocReviewLearningItems([]);
          setSelected((p) => ({ ...p, documentReviewLearning: [] }));
        } else if (selectedSkill === "form-response-draft") {
          setItems((p) => ({ ...p, formResponse: [] }));
        } else if (selectedSkill === "activity-draft") {
          setItems((p) => ({ ...p, activity: [] }));
        } else if (selectedSkill === "form-draft") {
          setItems((p) => ({ ...p, form: [] }));
        }
      } finally {
        if (!cancelled) setSkillSettingsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, seasonId, selectedSkill]);

  /** 있는 지침을 사람이 모두 껐는가. 서버는 빈 목록을 「고르지 않음」으로 보고 학교 기본 지침을 쓴다. */
  const guidelinesOff = (skill: TAlterSkillId) => {
    const key = KEY_OF[skill];
    return !!key && chosenIn.current[key] === seasonId && items[key].length > 0 && selected[key].length === 0;
  };

  return {
    guidelinesOff,
    skillSettingsLoading,
    expandedGuidelineId,
    setExpandedGuidelineId,
    syllabusGuidelineItems: items.syllabus,
    syllabusSelectedGuidelineIds: selected.syllabus,
    setSyllabusSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("syllabus", next),
    evalGuidelineItems: items.evaluation,
    evalSelectedGuidelineIds: selected.evaluation,
    setEvalSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("evaluation", next),
    archiveGuidelineItems: items.archive,
    archiveSelectedGuidelineIds: selected.archive,
    setArchiveSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("archive", next),
    docGuidelineItems: items.document,
    docSelectedGuidelineIds: selected.document,
    setDocSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("document", next),
    docReviewGuidelineItems: items.documentReview,
    docReviewSelectedGuidelineIds: selected.documentReview,
    setDocReviewSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("documentReview", next),
    docReviewLearningItems,
    docReviewSelectedLearningIds: selected.documentReviewLearning,
    setDocReviewSelectedLearningIds: (next: string[]) =>
      setSelectedKey("documentReviewLearning", next),
    formResponseGuidelineItems: items.formResponse,
    formResponseSelectedGuidelineIds: selected.formResponse,
    setFormResponseSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("formResponse", next),
    activityGuidelineItems: items.activity,
    activitySelectedGuidelineIds: selected.activity,
    setActivitySelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("activity", next),
    formGuidelineItems: items.form,
    formSelectedGuidelineIds: selected.form,
    setFormSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("form", next),
  };
};

export default useAlterGuidelineLibrary;
