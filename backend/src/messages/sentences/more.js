/** 서버 문장 종류 — more(내보내기·주소 확인·양식 모드·글 뽑기). 쓰는 법과 규칙은 ../sentences.js. 종류를 더하면 프런트 사전 common:srv와 tests/messages/sentences.fixed.js에도 더한다. */
export default {
  docExportUnreadable: { code: "DOC_EXPORT_UNREADABLE", ko: () => "내려받을 문서 내용을 읽지 못했어요." },
  docExportEmpty: { code: "DOC_EXPORT_EMPTY", ko: () => "내려받을 내용이 없어요." },
  exportFailed: { code: "EXPORT_FAILED", ko: () => "파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요." },
  quizAssessmentExclusive: { code: "QUIZ_ASSESSMENT_EXCLUSIVE", ko: () => "퀴즈 모드와 평가 모드는 동시에 사용할 수 없습니다." },
  urlEmptyOrLong: { code: "URL_EMPTY_OR_LONG", ko: () => "주소가 비었거나 너무 깁니다." },
  urlMalformed: { code: "URL_MALFORMED", ko: () => "주소 형식이 올바르지 않습니다." },
  urlHttpsOnly: { code: "URL_HTTPS_ONLY", ko: () => "https 주소만 쓸 수 있습니다." },
  urlNoCredentials: { code: "URL_NO_CREDENTIALS", ko: () => "주소에 계정 정보를 넣을 수 없습니다. 토큰 칸을 쓰세요." },
  urlInternal: { code: "URL_INTERNAL", ko: () => "내부망 주소에는 연결할 수 없습니다." },
  extractEmpty: { code: "EXTRACT_EMPTY", ko: () => "텍스트를 추출하지 못했습니다. 스캔 PDF이거나 지원되지 않는 형식일 수 있습니다." },
  extractShort: { code: "EXTRACT_SHORT", ko: () => "추출된 텍스트가 매우 짧습니다. 스캔본이면 OCR이 필요할 수 있습니다." },
  extractTruncated: { code: "EXTRACT_TRUNCATED", ko: ({ n }) => `본문이 저장 상한(${n}자)을 넘어 앞부분만 저장했습니다.` },
  extractLocked: { code: "EXTRACT_LOCKED", ko: () => "잠긴 파일이라 글자를 읽지 못했습니다. 잠금을 풀어 다시 올려 주세요." },
  libraryTeacherCap: { code: "LIBRARY_TEACHER_CAP", ko: ({ n }) => `개인·공유 학습정보는 최대 ${n}개까지 등록할 수 있습니다.` },
  librarySkillFull: { code: "LIBRARY_SKILL_FULL", ko: ({ n }) => `한 스킬에는 ${n}개까지 연결할 수 있습니다.` },
  aiKeyInvalid: { code: "AI_KEY_INVALID", ko: () => "API 키가 유효하지 않습니다." },
};
