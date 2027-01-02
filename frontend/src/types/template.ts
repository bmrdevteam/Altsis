/**
 * 공용 템플릿(#2778 저장소, #2786 화면). 서버 models/Template.js의 화면 쪽 모양.
 */

/** 종류: 보드 활동 | 시간표 | 강의계획서 | 출력 양식 | 꾸러미(#2791) | 보드 문서 | 보드(#2822) */
export type TTemplateKind =
  | "boardActivity"
  | "timetable"
  | "syllabus"
  | "print"
  | "pack"
  | "boardPost"
  | "board";

/** 보드 문서 템플릿의 본문(#2822). 작성자·대상 사람·첨부는 서버가 담지 않는다 */
export type TBoardPostPayload = {
  title?: string;
  content?: string;
  category?: string;
  isPinned?: boolean;
};

/** 보드 템플릿의 본문(#2822): 보드 설정과 담긴 활동·문서. 목록에는 이름만 온다(peek) */
export type TBoardPayload = {
  name?: string;
  description?: string;
  contentViewMode?: "table" | "blog";
  coverColor?: string;
  activities?: { title?: string }[];
  posts?: { title?: string }[];
};

/** 보드를 템플릿·파일에 담을 때 고른 것(#2822). activities가 없으면 모두, posts가 없으면 담지 않는다 */
export type TBoardPicks = { activities?: string[]; posts?: string[] };

/**
 * 분류(#2813): 템플릿 고르기 창의 묶음. 보드 활동 템플릿만 갖는다(서버 constants/templates.js의 TEMPLATE_CATEGORIES).
 * request: 신청·결재 · worksheet: 활동지 · lesson: 수업 활동 · record: 기록·성찰 · survey: 조사·예약 · etc: 기타
 */
export const TEMPLATE_CATEGORIES = [
  "request",
  "worksheet",
  "lesson",
  "record",
  "survey",
  "etc",
] as const;
export type TTemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

/** 고르기 창의 묶음: 보드 활동은 분류, 그 밖(관리자 양식·꾸러미)은 종류가 곧 묶음이다 */
export type TTemplateGroup =
  TTemplateCategory | Exclude<TTemplateKind, "boardActivity">;

/**
 * 공유 범위: 나만 | 아카데미(만든 학원의 사람 모두, 저장되는 글자는 school) | 전체(모든 학원).
 * 저장할 수 있는 사람은 누구나 어느 범위든 고른다(#2818: 「전체」도 승인 없이 바로 보인다).
 */
export const TEMPLATE_SCOPES = ["private", "school", "global"] as const;
export type TTemplateScope = (typeof TEMPLATE_SCOPES)[number];

/** 템플릿 고르기 창의 범위 고르기(#2801): 아카데미의 것(아카데미 + 내가 만든 나만) | 전체 */
export const PICKER_TABS = ["school", "global"] as const;
export type TPickerTab = (typeof PICKER_TABS)[number];

/** 이름 검사(#2801)가 찾은 한 줄. 서버 services/templateNameCheck.js */
export type TNameFinding = {
  type: "userName" | "userId" | "phone" | "email" | "rrn";
  /** 찾은 글자(주민등록번호는 뒷자리를 가린 것) */
  text: string;
  /** 가장 가까운 칸·양식 이름 */
  where: string;
  /** 앞뒤 글과 함께 */
  excerpt: string;
  count: number;
};
/** total이 findings보다 크면 상한을 넘은 것이다 */
export type TNameCheck = { findings: TNameFinding[]; total: number };

/** 목록에 오는 템플릿(본문 제외) */
export type TTemplate = {
  _id: string;
  kind: TTemplateKind;
  title: string;
  description?: string;
  /** 분류(#2813). 보드 활동에만 있고, 없으면 「기타」로 묶는다 */
  category?: TTemplateCategory;
  /** 적용한 횟수(#2813). 옛 템플릿에는 없다(0으로 본다) */
  useCount?: number;
  /** 본문의 한 조각(#2813): 카드의 작은 미리 보기와 특징 표시에 쓸 만큼만 온다(서버 services/templates.js의 PEEK_PATHS) */
  peek?: any;
  locale?: string;
  version: number;
  academyId?: string;
  scope: TTemplateScope;
  /** 작성자의 계정 번호와 학원. 다른 학원의 「전체」 템플릿에는 오지 않는다(서버가 뺀다. 소유자에게는 학원만 온다) */
  createdBy?: string;
  /** 작성자 이름(#2818). 「전체」에서도 온다. 기본 템플릿과 소유자가 올린 것은 「Altsis」 */
  createdByName?: string;
  /** 버전(#2818): 작성자가 내용을 바꿀 때마다 하나 오른다. 옛 템플릿에는 없다(1로 본다) */
  revision?: number;
  /** 이 사람이 고칠 수 있는지·지울 수 있는지(#2818). 규칙은 서버 한 곳(services/templates.js)에 있고 화면은 이 값대로 단추를 보인다 */
  can?: { edit: boolean; remove: boolean };
  createdAt?: string;
  updatedAt?: string;
};

/**
 * 「내용 바꾸기」(#2818)로 서버에 보낼 값. 보드 활동·관리자 양식은 다시 담을 원본(source),
 * 꾸러미는 만들 때처럼 학교와 담을 것들이다
 */
export type TTemplateContent =
  | ({ source: string } & TBoardPicks)
  | {
      school: string;
      season?: string;
      formArchive: string[];
      formEvaluation: string[];
      forms: string[];
    };

/** 템플릿 파일(#2804): 내려받기가 주고 올리기가 받는다. 만든 학원·사람은 담기지 않는다 */
export type TTemplateFile = {
  format: string;
  kind: TTemplateKind;
  locale?: string;
  version: number;
  title: string;
  description?: string;
  category?: TTemplateCategory;
  payload: unknown;
};

/** 파일 하나를 넣은 결과(#2804). check: 이름 검사에 걸려 멈춤 */
export type TFileStatus = "done" | "skipped" | "failed" | "check";
export type TFileRow = {
  key: string;
  name: string;
  status: TFileStatus;
  /** 기본 템플릿을 맞춘 줄이면 무엇을 했는지 */
  action?: TDefaultsAction;
  /** 이름 검사에서 찾은 것(status가 check일 때) */
  check?: TNameCheck;
};

/** 기본 템플릿으로 하는 일: 없는 것을 넣기 · 달라진 것을 지금 내용으로 바꾸기 · 이제 기본 템플릿이 아닌 것을 빼기 */
export const DEFAULTS_ACTIONS = ["add", "update", "remove"] as const;
export type TDefaultsAction = (typeof DEFAULTS_ACTIONS)[number];

/** 이미 들어 있는 것. untouched: 넣은 뒤 아무도 고치지 않았다(바꾸거나 빼도 잃을 것이 없다) */
export type TDefaultsRow = TTemplate & { untouched: boolean };
/** 저장소의 기본 템플릿과 「전체」를 견준 계획 */
export type TDefaultsPlan = {
  add: { kind: TTemplateKind; title: string }[];
  update: TDefaultsRow[];
  remove: TDefaultsRow[];
};

/** 기본 템플릿을 맞춘 결과: 한 일마다 한 줄 */
export type TDefaultsResult = {
  items: {
    key: string;
    action: TDefaultsAction;
    kind?: TTemplateKind;
    title?: string;
    status: Exclude<TFileStatus, "check">;
  }[];
};

/** 미리 보기용: 본문(변환기가 「템플릿」 쓰임으로 내보낸 모양)을 실은 템플릿 */
export type TTemplateDetail<TPayload = any> = TTemplate & { payload: TPayload };

/** 적용할 때 되살린 사람 수와 되살리지 못한 자리 수(보드 활동) */
export type TTemplatePeople = { restored: number; missing: number };

/**
 * 특징(#2813): 본문에서 계산한다(저장하지 않는다). 카드와 미리 보기의 표시(chip), 미리 보기 옆의 설정 요약에 쓴다.
 * approval: 결재 N단계 · duplicate: 겹침 방지 · rubric: 채점 기준표 N개 · aiChat: AI 대화 · doc: 문서 작성 ·
 * weekly: 매주 반복 · weekdays: 받는 요일 · resubmit: 다시 제출 · shared: 응답 공개
 */
export type TTemplateTraitKey =
  | "approval"
  | "duplicate"
  | "rubric"
  | "aiChat"
  | "doc"
  | "weekly"
  | "weekdays"
  | "resubmit"
  | "shared";
export type TTemplateTrait = {
  key: TTemplateTraitKey;
  /** 카드에 표시로 보이는지. 아니면 설정 요약에만 나온다 */
  chip: boolean;
  /** 수가 있는 특징(결재 단계, 채점 기준표) */
  n?: number;
  /** 설정 요약의 값(칸 이름, 요일 등). 본문에서 온 글이다 */
  detail?: string;
};

/** 미리 보기의 한 줄: 종류마다 본문에서 뽑는다(보드 활동이면 칸 이름과 칸 종류) */
export type TTemplatePreviewRow = { key: string; label: string; meta?: string };

/** 꾸러미(#2791)를 적용할 때 고르는 갈래. 들어가는 순서와 같다(서버 constants/templates.js의 PACK_PARTS) */
export const PACK_PARTS = [
  "formArchive",
  "formEvaluation",
  "timetable",
  "syllabus",
  "print",
] as const;
export type TPackPart = (typeof PACK_PARTS)[number];

/** 꾸러미 본문: 기록 양식 · 평가 항목 · 관리자 양식(시간표·강의계획서·출력) */
export type TPackPayload = {
  pack?: string;
  language?: string;
  version?: number;
  formArchive?: { label: string; fields?: { label: string }[] }[];
  formEvaluation?: { label: string }[];
  forms?: { type: "timetable" | "syllabus" | "print"; title: string }[];
};

/** 건너뛰는 까닭(서버 services/templatePackPlan.js의 SKIP_REASONS). 문구는 admin:forms.pack.reason */
export type TPackSkipReason =
  "exists" | "inTrash" | "noSeason" | "hasData" | "assigned" | "notCreated";

/**
 * 계획·결과의 한 줄. part가 seasonTimetable·seasonSyllabus면 학기에 그 양식을 지정하는 일이다.
 * status는 적용한 뒤에만 온다: done(들어감) · skipped(건너뜀) · failed(실패) · pending(실패한 뒤라 들어가지 않음)
 */
export type TPackPlanItem = {
  part: TPackPart | "seasonTimetable" | "seasonSyllabus";
  name: string;
  action: "add" | "skip";
  reason?: TPackSkipReason;
  status?: "done" | "skipped" | "failed" | "pending";
};

/** 맞추기(#2808)의 종류: 학기 이름 · 학년 · 교과 이름(서버 templateConverter/packMatch.js의 MATCH_KINDS) */
export type TPackMatchKind = "term" | "grade" | "subject";

/** 고른 짝: 종류마다 「꾸러미의 이름 → 이 학교의 이름」. 빈 글자는 그대로 둔다 */
export type TPackMatch = Partial<
  Record<TPackMatchKind, Record<string, string>>
>;

/** 미리 보기가 알려 주는 한 종류의 맞추기: 꾸러미에 쓰인 이름과 지금 고른 이름, 이 학교에서 고를 수 있는 이름 */
export type TPackMatchGroup = {
  kind: TPackMatchKind;
  names: { from: string; to: string }[];
  options: string[];
};

/** 미리 보기(들어갈 것 / 건너뛸 것). 적용 결과는 complete와 (실패했으면) failed가 더 온다 */
export type TPackPlan = {
  school: { _id: string; schoolId?: string; schoolName?: string };
  season: { _id: string; year?: string; term?: string } | null;
  items: TPackPlanItem[];
  /** 꾸러미에 맞출 이름이 있을 때만 온다(미리 보기) */
  match?: TPackMatchGroup[];
  complete?: boolean;
  failed?: { part: string };
};

/** 꾸러미를 적용할 대상: 학교(_id), 학기(_id, 없으면 평가 항목과 학기 지정을 건너뛴다), 갈래, (골랐으면) 맞추기 */
export type TPackTarget = {
  school: string;
  season?: string;
  parts: TPackPart[];
  match?: TPackMatch;
};

/** 학원을 추가하며 고르는 시작 꾸러미(#2798). 서버 services/academyStarter.js */
export type TStarterAsk = {
  /** 「전체」 꾸러미의 _id */
  template: string;
  parts: TPackPart[];
  school: { schoolId: string; schoolName: string };
  season: { year: string; term: string };
};

/** 학원 관리자가 학교를 추가하며 고르는 시작 꾸러미(#2808). 학교는 학교 추가 창의 ID·이름이다 */
export type TSchoolStarterAsk = Pick<
  TStarterAsk,
  "template" | "parts" | "season"
>;

/**
 * 학원을 만든 뒤 시작 꾸러미를 적용한 결과. 적용이 실패해도 학원은 만들어져 있다.
 * result는 항목마다의 상태, stoppedAt은 결과 없이 멈춘 단계(첫 학교 · 첫 학기 · 적용)다
 */
export type TStarterReport = {
  template: { _id: string; title: string };
  school: { _id: string; schoolId: string; schoolName: string } | null;
  season: { _id: string; year: string; term: string } | null;
  result?: TPackPlan;
  stoppedAt?: "school" | "season" | "apply";
};
