import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { TAlterSkillId } from "contexts/alterContext";
import { TGuidelineItem } from "./types";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

/** 스킬마다 고른 것을 두는 칸. 여기에 있는 스킬만 지침을 고른다. */
const KEY_OF: Partial<Record<TAlterSkillId, TGuideKey>> = {
  "syllabus-draft": "syllabus",
  "evaluation-draft": "evaluation",
  "archive-draft": "archive",
  "document-draft": "document",
  "document-review": "documentReview",
  "form-response-draft": "formResponse",
  "activity-draft": "activity",
  "form-draft": "form",
  "deck-draft": "deck",
  "sheet-draft": "sheet",
  "site-draft": "site",
  "assessment-grade": "grade",
};

const KEYS = ["syllabus", "evaluation", "archive", "document", "documentReview", "formResponse", "activity", "form", "deck", "sheet", "site", "grade"] as const;
type TGuideKey = (typeof KEYS)[number];
type GuidelineMap = Record<TGuideKey, TGuidelineItem[]>;
type SelectedMap = Record<TGuideKey | "documentReviewLearning", string[]>;

const emptyItems = () => Object.fromEntries(KEYS.map((key) => [key, []])) as unknown as GuidelineMap;
const emptySelected = () => Object.fromEntries([...KEYS, "documentReviewLearning"].map((key) => [key, []])) as unknown as SelectedMap;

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
    const key = KEY_OF[selectedSkill];
    if (!key) return;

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

        setItems((prev) => ({ ...prev, [key]: filtered }));
        setSelected((prev) => ({
          ...prev,
          [key]: pickIds(prev[key], filtered, defaults, chosenIn.current[key] === seasonId),
        }));
        if (key === "documentReview") {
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
        setItems((prev) => ({ ...prev, [key]: [] }));
        if (key === "documentReview") {
          setDocReviewLearningItems([]);
          setSelected((prev) => ({ ...prev, documentReviewLearning: [] }));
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

  const toggle = (key: keyof SelectedMap) => (id: string) => setSelectedKey(key, selected[key].includes(id) ? selected[key].filter((one) => one !== id) : [...selected[key], id]);
  const shownKey = KEY_OF[selectedSkill];

  return {
    /** 지금 스킬의 지침과 고르는 법 */
    guides: { items: shownKey ? items[shownKey] : [], picked: shownKey ? selected[shownKey] : [], toggle: shownKey ? toggle(shownKey) : () => undefined },
    /** 문서 점검이 참고할 학습정보 */
    learning: { items: docReviewLearningItems, picked: selected.documentReviewLearning, toggle: toggle("documentReviewLearning") },
    guidelinesOff,
    skillSettingsLoading,
    expandedGuidelineId,
    setExpandedGuidelineId,
    syllabusSelectedGuidelineIds: selected.syllabus,
    setSyllabusSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("syllabus", next),
    evalSelectedGuidelineIds: selected.evaluation,
    setEvalSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("evaluation", next),
    archiveSelectedGuidelineIds: selected.archive,
    setArchiveSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("archive", next),
    docSelectedGuidelineIds: selected.document,
    setDocSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("document", next),
    docReviewSelectedGuidelineIds: selected.documentReview,
    setDocReviewSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("documentReview", next),
    docReviewSelectedLearningIds: selected.documentReviewLearning,
    setDocReviewSelectedLearningIds: (next: string[]) =>
      setSelectedKey("documentReviewLearning", next),
    formResponseSelectedGuidelineIds: selected.formResponse,
    setFormResponseSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("formResponse", next),
    activitySelectedGuidelineIds: selected.activity,
    setActivitySelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("activity", next),
    formSelectedGuidelineIds: selected.form,
    setFormSelectedGuidelineIds: (next: string[]) =>
      setSelectedKey("form", next),
  };
};

export default useAlterGuidelineLibrary;
