/**
 * 기본 템플릿 가운데 스크립트로 만드는 파일들(#2809). `scripts/buildTemplateSeeds.js`가 쓰고, 시험이 저장소의 파일과 견준다.
 *
 * 만드는 것:
 *  - `print-student-record.json`: 출력 양식 「생활기록부」(낱개)
 *  - `pack-project-school-high.json`: 이미 있는 꾸러미에 그 출력 양식을 담는다(기록 양식·평가 항목·시간표·강의계획서는 그대로)
 *  - `pack-school-record-standard-high.json`: 꾸러미 「학교생활기록부 표준 (고등)」
 * DB를 읽거나 쓰지 않는다.
 */
import { TEMPLATE_FILE_FORMAT } from "./constants.js";
import { buildProjectRecordForm } from "./projectRecord.js";
import { STANDARD_PACK_DESCRIPTION, STANDARD_PACK_TITLE, buildStandardPack } from "./standardRecord.js";

export const PROJECT_PACK_FILE = "pack-project-school-high.json";
export const PROJECT_RECORD_FILE = "print-student-record.json";
export const STANDARD_PACK_FILE = "pack-school-record-standard-high.json";

const templateFile = (kind, title, description, payload) => ({ format: TEMPLATE_FILE_FORMAT, kind, locale: "ko", version: 1, title, description, payload });

/**
 * @param {object} projectPackFile 지금 저장소에 있는 `pack-project-school-high.json`
 * @returns {Record<string, object>} 파일 이름 → 템플릿 파일
 */
export const buildTemplateSeedFiles = (projectPackFile) => {
  const record = buildProjectRecordForm();
  const kept = (projectPackFile.payload.forms || []).filter((form) => form.type !== "print");
  return {
    [PROJECT_RECORD_FILE]: templateFile("print", record.title, "꾸러미 「프로젝트 학교 방식 (고등)」의 기록 양식과 평가 항목을 읽는 생활기록부", record),
    [PROJECT_PACK_FILE]: { ...projectPackFile, payload: { ...projectPackFile.payload, forms: [...kept, record] } },
    [STANDARD_PACK_FILE]: templateFile("pack", STANDARD_PACK_TITLE, STANDARD_PACK_DESCRIPTION, buildStandardPack()),
  };
};

/** 파일에 적는 글. 저장소의 기본 템플릿 파일과 같은 모양(두 칸 들여쓰기, 끝에 줄 바꿈)이다. */
export const seedFileText = (file) => `${JSON.stringify(file, null, 2)}\n`;
