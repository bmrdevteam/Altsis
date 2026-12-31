/** Alter가 읽는 첨부 파일 종류. 서버(backend/src/services/alterAttachments.js READERS)와 같은 목록이다. */
export const ALTER_FILE_ACCEPT =
  ".xlsx,.xlsm,.hwp,.hwpx,.docx,.pptx,.pdf,.csv,.txt,.md,text/plain,text/markdown,text/csv,application/pdf";

export const ALTER_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";
/** 카드의 「파일 추가」와 「+ › 파일」. 사진도 파일이라 함께 고를 수 있다. */
export const ALTER_ANY_ACCEPT = `${ALTER_FILE_ACCEPT},${ALTER_IMAGE_ACCEPT}`;

const NAMES = /\.(png|jpe?g|webp|txt|md|markdown|csv|pdf|docx?|hwpx?|xls[xm]?|pptx?)$/i;
const TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/pdf",
];

/** 이름만 아는 파일(자료 드라이브)에서 고를 수 있는가 */
export const isAlterFileName = (name: string) => NAMES.test(name);

/** 옛 형식(xls·doc·ppt)도 받는다. 서버가 무엇으로 다시 저장하면 되는지 알려 준다. */
export const isAcceptedAlterFile = (file: File) =>
  NAMES.test(file.name) || TYPES.includes(String(file.type || "").toLowerCase());
