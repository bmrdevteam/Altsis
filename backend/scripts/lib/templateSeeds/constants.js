/**
 * 만드는 스크립트가 쓰는 템플릿 형식의 값. 변환기(src/services/templateConverter)를 불러오면 서버 설정(파일 저장소 환경 값)까지
 * 읽으려 해 스크립트가 서버 설정 없이 돌지 못한다. 그래서 값만 여기에 두고, 변환기의 값과 같은지는 시험이 본다
 * (`tests/services/templateSeedLinks.test.js`).
 */

/** 출력 양식 경로에서 학교 아이디가 있던 자리(templateConverter/adminForm.js의 SCHOOL_ID_PLACEHOLDER) */
export const SCHOOL_ID_PLACEHOLDER = "{{schoolId}}";
/** 템플릿 파일의 표시(templateConverter/templateFile.js의 TEMPLATE_FILE_FORMAT) */
export const TEMPLATE_FILE_FORMAT = "altsis-template";
/** 기본 템플릿 폴더. 스크립트와 서버는 backend/에서 돈다(services/templateSeeds.js의 TEMPLATE_SEED_DIR) */
export const TEMPLATE_SEED_FOLDER = "seed/templates";
/** 지난 기본 템플릿의 기록(past.js가 쓰고 services/templateSeeds.js가 읽는다) */
export const PAST_TEMPLATES_FILE = "seed/past-templates.json";
