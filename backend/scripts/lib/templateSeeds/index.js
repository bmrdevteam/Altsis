/**
 * 기본 템플릿 가운데 스크립트로 만드는 파일들(#2809, #2825). `scripts/buildTemplateSeeds.js`가 쓰고, 시험이 저장소의 파일과 견준다.
 *
 * 만드는 것:
 *  - `activity-*.json`: 보드 활동(activities.js)
 *  - `boards-*.json`: 보드. 활동은 낱개 보드 활동과 같은 본문을 담는다(boards.js)
 *  - `doc-*.json`: 보드 문서(boardDocs.js)
 *  - `syllabus-semester.json`: 한 학기 강의계획서(syllabus.js)
 *  - `pack-project-school-high.json`: 이미 있는 양식 세트에 출력 양식 「생활기록부」를 담는다(기록 양식·평가 항목·시간표·강의계획서는 그대로)
 *  - `pack-school-record-standard-high.json`: 양식 세트 「학교생활기록부 표준 (고등)」
 *  - `pack-us-high-school.json`: 양식 세트 「U.S. High School」(영어)
 * 손으로 두는 파일은 HAND_KEPT_FILES뿐이다. 그 밖의 파일은 정의에서 빠지면 스크립트가 지운다.
 * DB를 읽거나 쓰지 않는다.
 */
import { TEMPLATE_FILE_FORMAT } from "./constants.js";
import { buildProjectRecordForm } from "./projectRecord.js";
import { BOARD_DOCS, DOC_TEMPLATES, boardDocPayload } from "./boardDocs.js";
import { ACTIVITY_TEMPLATES, buildActivityPayload } from "./activities.js";
import { BOARD_TEMPLATES, buildBoardPayload } from "./boards.js";
import { STANDARD_PACK_DESCRIPTION, STANDARD_PACK_TITLE, buildStandardPack } from "./standardRecord.js";
import { SEMESTER_SYLLABUS_DESCRIPTION, SEMESTER_SYLLABUS_TITLE, buildSemesterSyllabus } from "./syllabus.js";
import { US_PACK_DESCRIPTION, US_PACK_TITLE, buildUsHighSchoolPack } from "./usHighSchool.js";

export const PROJECT_PACK_FILE = "pack-project-school-high.json";
export const STANDARD_PACK_FILE = "pack-school-record-standard-high.json";
export const US_PACK_FILE = "pack-us-high-school.json";
export const SEMESTER_SYLLABUS_FILE = "syllabus-semester.json";

const templateFile = (kind, title, description, payload, locale = "ko") => ({ format: TEMPLATE_FILE_FORMAT, kind, locale, version: 1, title, description, payload });

/** 정의 없이 손으로 두는 파일 */
export const HAND_KEPT_FILES = Object.freeze(["timetable-5day-8period.json"]);

/** 정의마다의 파일 이름 */
export const ACTIVITY_TEMPLATE_FILES = Object.freeze(Object.keys(ACTIVITY_TEMPLATES));
export const BOARD_TEMPLATE_FILES = Object.freeze(Object.keys(BOARD_TEMPLATES));
export const DOC_TEMPLATE_FILES = Object.freeze(Object.keys(DOC_TEMPLATES));

const activityTemplateFiles = () =>
  Object.fromEntries(
    Object.entries(ACTIVITY_TEMPLATES).map(([name, activity]) => {
      const { payload, ...file } = templateFile("boardActivity", activity.title, activity.description, buildActivityPayload(activity), activity.locale);
      return [name, { ...file, category: activity.category, payload }];
    })
  );

/** 보드 템플릿 파일들. 담는 활동은 낱개 보드 활동 파일의 본문이다. */
const boardTemplateFiles = (activityFiles) => {
  const activityByTitle = new Map(Object.values(activityFiles).map((file) => [file.title, file.payload]));
  return Object.fromEntries(
    Object.entries(BOARD_TEMPLATES).map(([name, board]) => [name, templateFile("board", board.name, board.description, buildBoardPayload(board, activityByTitle))])
  );
};

const docTemplateFiles = () =>
  Object.fromEntries(
    Object.entries(DOC_TEMPLATES).map(([name, { doc }]) => [name, templateFile("boardPost", BOARD_DOCS[doc].title, BOARD_DOCS[doc].description, boardDocPayload(doc))])
  );

/**
 * @param {object} projectPackFile 지금 저장소에 있는 `pack-project-school-high.json`
 * @returns {Record<string, object>} 파일 이름 → 템플릿 파일
 */
export const buildTemplateSeedFiles = (projectPackFile) => {
  const record = buildProjectRecordForm();
  const activities = activityTemplateFiles();
  const kept = (projectPackFile.payload.forms || []).filter((form) => form.type !== "print");
  return {
    [PROJECT_PACK_FILE]: { ...projectPackFile, payload: { ...projectPackFile.payload, forms: [...kept, record] } },
    [STANDARD_PACK_FILE]: templateFile("pack", STANDARD_PACK_TITLE, STANDARD_PACK_DESCRIPTION, buildStandardPack()),
    [US_PACK_FILE]: templateFile("pack", US_PACK_TITLE, US_PACK_DESCRIPTION, buildUsHighSchoolPack(), "en"),
    [SEMESTER_SYLLABUS_FILE]: templateFile("syllabus", SEMESTER_SYLLABUS_TITLE, SEMESTER_SYLLABUS_DESCRIPTION, buildSemesterSyllabus()),
    ...activities,
    ...boardTemplateFiles(activities),
    ...docTemplateFiles(),
  };
};

/** 파일에 적는 글. 저장소의 기본 템플릿 파일과 같은 모양(두 칸 들여쓰기, 끝에 줄 바꿈)이다. */
export const seedFileText = (file) => `${JSON.stringify(file, null, 2)}\n`;
