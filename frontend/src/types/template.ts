/**
 * 공용 템플릿(#2778 저장소, #2786 화면). 서버 models/Template.js의 화면 쪽 모양.
 */

/** 종류: 보드 활동 | 시간표 | 강의계획서 | 출력 양식 */
export type TTemplateKind =
  "boardActivity" | "timetable" | "syllabus" | "print";

/** 공유 범위: 나만 | 우리 학교 */
export type TTemplateScope = "private" | "school";

export const TEMPLATE_SCOPES: TTemplateScope[] = ["private", "school"];

/** 목록에 오는 템플릿(본문 제외) */
export type TTemplate = {
  _id: string;
  kind: TTemplateKind;
  title: string;
  description?: string;
  locale?: string;
  version: number;
  academyId: string;
  scope: TTemplateScope;
  createdBy: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
};

/** 미리 보기용: 본문(변환기가 「템플릿」 쓰임으로 내보낸 모양)을 실은 템플릿 */
export type TTemplateDetail<TPayload = any> = TTemplate & { payload: TPayload };

/** 적용할 때 되살린 사람 수와 되살리지 못한 자리 수(보드 활동) */
export type TTemplatePeople = { restored: number; missing: number };

/** 미리 보기의 한 줄: 종류마다 본문에서 뽑는다(보드 활동이면 칸 이름과 칸 종류) */
export type TTemplatePreviewRow = { key: string; label: string; meta?: string };
