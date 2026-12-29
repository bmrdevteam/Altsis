/** 서버 문장 종류 — common. 쓰는 법과 규칙은 ../sentences.js. 종류를 더하면 프런트 사전 common:srv와 tests/messages/sentences.fixed.js에도 더한다. */
export default {
  serverError: { code: "SERVER_ERROR", ko: () => "서버 오류가 발생했습니다." },
  fileTooLarge: { code: "FILE_TOO_LARGE", ko: ({ mb }) => `파일 크기는 ${mb}MB를 초과할 수 없습니다.` },
  aiRefFileTypeUnsupported: { code: "AI_REF_FILE_TYPE_UNSUPPORTED", ko: () => "지원하지 않는 파일 형식입니다. PDF, HWP, HWPX, DOCX, XLSX, PPTX, TXT, MD, CSV 파일만 업로드할 수 있습니다." },
  fileNotFound: { code: "FILE_NOT_FOUND", ko: () => "파일을 찾을 수 없습니다." },
  noPermission: { code: "NO_PERMISSION", ko: () => "권한이 없습니다." },
};
