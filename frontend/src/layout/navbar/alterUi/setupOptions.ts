import type { PrepKind } from "./draftUi";
import type { TAlterSetupOption, TAlterSetupOptionKey } from "./setupCard";
import type { TSearchSeasonScope } from "./types";

const writeModeLabel = (mode?: string) =>
  mode === "refine"
    ? "다듬기"
    : mode === "sameText"
      ? "선택 학생 동일 문구"
      : mode === "perStudent"
        ? "학생별 차별 작성"
        : "새 작성";

/** 설정 카드에 기록할 화면 상태. 학생은 개수만 받는다(이름·id 없음). */
export type SetupSnapshot = {
  searchSeasonScope?: TSearchSeasonScope;
  writeMode?: string;
  /** 고른 형태의 이름 */
  shape?: string;
  /** 켜 둔 바탕 자료의 이름 */
  basis?: string[];
  /** 활동에 꼭 넣을 것의 이름 */
  mustHave?: string[];
  formTypeLabel?: string;
  deck?: { mode: string; mood: string; pictures: string };
  sheetPlace?: string;
  image?: { style: string; ratio: string; use: string };
  look?: string;
  targetLabels?: string[];
  contextLabels?: string[];
  /** 학생 범위: 미작성 행만 / 전체 */
  scope?: "empty" | "all";
  fillEmptyOnly?: boolean;
  targetFieldCount?: number;
  studentCount?: number;
  guidelineIds?: string[];
  learningIds?: string[];
};

/** 설정 기록에 남길 줄. 이름과 값은 서버(services/alterSetup.js)가 허용하는 한국어 글이다. */
export const optionsFor = (
  prepKind: NonNullable<PrepKind>,
  s: SetupSnapshot
): TAlterSetupOption[] => {
  const out: TAlterSetupOption[] = [];
  const add = (key: TAlterSetupOptionKey, label: string, value?: string) => {
    if (value == null || value === "") return;
    out.push({ key, label, value });
  };
  const guidelineCount = (s.guidelineIds || []).length;
  const addGuidelines = () =>
    guidelineCount > 0 && add("guidelineCount", "지침", String(guidelineCount));
  const addLabels = () => {
    add("targetFields", "작성 항목", (s.targetLabels || []).join(", "));
    add("contextFields", "참고 항목", (s.contextLabels || []).join(", "));
  };
  const addBasis = () => add("basis", "바탕", (s.basis || []).join(", "));
  const addScope = () =>
    s.scope && add("scope", "범위", s.scope === "empty" ? "미작성 행만" : "전체");
  const addStudents = () =>
    s.studentCount != null && add("studentCount", "학생", String(s.studentCount));

  switch (prepKind) {
    case "search":
      add(
        "seasonScope",
        "학기 범위",
        s.searchSeasonScope === "activated" ? "활성 학기 전부" : "현재 학기"
      );
      break;
    case "syllabus":
      addBasis();
      addGuidelines();
      break;
    case "evaluation":
      addLabels();
      addBasis();
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 종합 재작성"
      );
      addStudents();
      addGuidelines();
      break;
    case "archive":
      addLabels();
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 덮어쓰기 가능"
      );
      addStudents();
      addGuidelines();
      break;
    case "document":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      add("docType", "형태", s.shape);
      addBasis();
      add("look", "스타일", s.look);
      addGuidelines();
      break;
    case "document-review": {
      addGuidelines();
      const learning = (s.learningIds || []).length;
      if (learning > 0) add("learningCount", "학습정보", String(learning));
      break;
    }
    case "form-response":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      if (s.targetFieldCount != null) {
        add("targetFieldCount", "필드", String(s.targetFieldCount));
      }
      if (s.fillEmptyOnly) add("fillEmptyOnly", "빈 칸만", "예");
      addGuidelines();
      break;
    case "activity":
    case "form":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      if (prepKind === "activity") {
        add("formType", "형태", s.shape);
        addBasis();
        add("mustHave", "꼭 넣을 것", (s.mustHave || []).join(", "));
      } else {
        add("formType", "양식 종류", s.formTypeLabel);
        add("shape", "형태", s.shape);
        add("look", "스타일", s.look);
      }
      addGuidelines();
      break;
    case "deck":
      add("shape", "형태", s.shape);
      addBasis();
      add("deckMode", "디자인", s.deck?.mode);
      add("look", "스타일", s.look);
      add("deckMood", "느낌", s.deck?.mood);
      add("deckPictures", "그림", s.deck?.pictures);
      addGuidelines();
      break;
    case "sheet":
      add("shape", "형태", s.shape);
      addBasis();
      add("sheetPlace", "자리", s.sheetPlace);
      add("look", "스타일", s.look);
      addGuidelines();
      break;
    case "site":
      add("shape", "형태", s.shape);
      addBasis();
      add("look", "스타일", s.look);
      addGuidelines();
      break;
    case "image":
      add("imageStyle", "그림체", s.image?.style);
      add("imageRatio", "비율", s.image?.ratio);
      add("imageUse", "쓸 곳", s.image?.use);
      break;
    case "assessment-grade":
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 덮어쓰기"
      );
      addStudents();
      addGuidelines();
      break;
    default:
      break;
  }
  return out;
};
