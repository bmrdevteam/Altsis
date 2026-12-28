/**
 * 기본 템플릿 가운데 스크립트로 만드는 파일들(#2809, #2825). `scripts/buildTemplateSeeds.js`가 쓰고, 시험이 저장소의 파일과 견준다.
 *
 * 만드는 것:
 *  - `print-student-record.json`: 출력 양식 「생활기록부」(낱개)
 *  - `pack-project-school-high.json`: 이미 있는 꾸러미에 그 출력 양식을 담는다(기록 양식·평가 항목·시간표·강의계획서는 그대로)
 *  - `pack-school-record-standard-high.json`: 꾸러미 「학교생활기록부 표준 (고등)」
 *  - `pack-us-high-school.json`: 꾸러미 「U.S. High School」(영어)
 *  - `boards-*.json`: 보드 템플릿 5종. 활동은 낱개 기본 보드 활동 파일(`board-*.json`)의 본문을 그대로 담는다
 *  - `doc-*.json`: 보드 문서 템플릿 8종
 * DB를 읽거나 쓰지 않는다.
 */
import { TEMPLATE_FILE_FORMAT } from "./constants.js";
import { buildProjectRecordForm } from "./projectRecord.js";
import { BOARD_DOCS, DOC_TEMPLATES, boardDocPayload } from "./boardDocs.js";
import { BOARD_TEMPLATES, buildBoardPayload } from "./boards.js";
import { STANDARD_PACK_DESCRIPTION, STANDARD_PACK_TITLE, buildStandardPack } from "./standardRecord.js";
import { US_PACK_DESCRIPTION, US_PACK_TITLE, buildUsHighSchoolPack } from "./usHighSchool.js";

export const PROJECT_PACK_FILE = "pack-project-school-high.json";
export const PROJECT_RECORD_FILE = "print-student-record.json";
export const STANDARD_PACK_FILE = "pack-school-record-standard-high.json";
export const US_PACK_FILE = "pack-us-high-school.json";

const templateFile = (kind, title, description, payload, locale = "ko") => ({ format: TEMPLATE_FILE_FORMAT, kind, locale, version: 1, title, description, payload });

/** 보드 템플릿과 문서 템플릿의 파일 이름 */
export const BOARD_TEMPLATE_FILES = Object.freeze(Object.keys(BOARD_TEMPLATES));
export const DOC_TEMPLATE_FILES = Object.freeze(Object.keys(DOC_TEMPLATES));

const BOARD_ACTIVITY_KIND = "boardActivity";

/** 보드 템플릿 파일들. 담는 활동은 낱개 기본 보드 활동 파일의 본문이다. */
const boardTemplateFiles = (seedFiles) => {
  const activityByTitle = new Map(seedFiles.filter((file) => file?.kind === BOARD_ACTIVITY_KIND).map((file) => [file.title, file.payload]));
  return Object.fromEntries(
    Object.entries(BOARD_TEMPLATES).map(([name, board]) => [name, templateFile("board", board.name, board.description, buildBoardPayload(board, activityByTitle))])
  );
};

const docTemplateFiles = () =>
  Object.fromEntries(
    Object.entries(DOC_TEMPLATES).map(([name, { doc, title }]) => [name, templateFile("boardPost", title || BOARD_DOCS[doc].title, BOARD_DOCS[doc].description, boardDocPayload(doc))])
  );

/**
 * @param {object} projectPackFile 지금 저장소에 있는 `pack-project-school-high.json`
 * @param {object[]} seedFiles 지금 저장소에 있는 기본 템플릿 파일들(보드 템플릿이 담을 낱개 보드 활동을 여기서 찾는다)
 * @returns {Record<string, object>} 파일 이름 → 템플릿 파일
 */
export const buildTemplateSeedFiles = (projectPackFile, seedFiles) => {
  const record = buildProjectRecordForm();
  const kept = (projectPackFile.payload.forms || []).filter((form) => form.type !== "print");
  return {
    [PROJECT_RECORD_FILE]: templateFile("print", record.title, "양식 세트 「프로젝트 학교 방식 (고등)」의 기록 양식과 평가 항목을 읽는 생활기록부", record),
    [PROJECT_PACK_FILE]: { ...projectPackFile, payload: { ...projectPackFile.payload, forms: [...kept, record] } },
    [STANDARD_PACK_FILE]: templateFile("pack", STANDARD_PACK_TITLE, STANDARD_PACK_DESCRIPTION, buildStandardPack()),
    [US_PACK_FILE]: templateFile("pack", US_PACK_TITLE, US_PACK_DESCRIPTION, buildUsHighSchoolPack(), "en"),
    ...boardTemplateFiles(seedFiles),
    ...docTemplateFiles(),
  };
};

/** 파일에 적는 글. 저장소의 기본 템플릿 파일과 같은 모양(두 칸 들여쓰기, 끝에 줄 바꿈)이다. */
export const seedFileText = (file) => `${JSON.stringify(file, null, 2)}\n`;
