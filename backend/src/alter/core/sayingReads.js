/**
 * 화면 글 틀(sayings.js) 가운데 확인 카드 밖의 글: 읽기 도구의 결과 한 줄(read.*), 생각 과정의 단계 줄(think.*),
 * 도구가 만든 질문 카드의 물음·사실 줄·보기(read.ask.*). 틀은 프런트 ko 사전(`alter:read.*`·`alter:think.*`)과 같은 글자다
 * (tools/__tests__/sayingReads.test.js). 결과 한 줄의 틀은 화면에 보이는 줄(core/stepText.js의 첫 문장, 끝 마침표 없음)이다 —
 * Alter·MCP에 가는 결과 글은 도구가 따로 만들고 바꾸지 않는다(core/sayLine.js). No domain imports.
 */
export const READ_SAYINGS = {
  // 읽기 도구의 결과 한 줄(화면 줄). 값이 끼지 않는 줄은 프런트 대응표(serverWords.json의 stepSummary)에 있다
  "read.students": "학생 {{n}}명",
  "read.studentsOf": "학생 {{total}}명 중 {{n}}명",
  "read.events": "일정 {{n}}건(개인 {{personal}}, 수업 {{course}}, 학교 {{school}})",
  "read.triggerEvents": "이벤트 {{n}}건",
  "read.boards": "볼 수 있는 보드 {{n}}개: {{list}}",
  "read.post": "「{{board}}」 보드의 글 「{{title}}」",
  "read.postDraft": "「{{board}}」 보드의 비공개 초안 「{{title}}」",
  "read.guide": "‘{{query}}’ 찾음: 안내 {{n}}건",
  "read.guideNone": "‘{{query}}’ 찾음: 안내 없음",
  "read.guideOff": "‘{{query}}’ 찾음: 이 기능을 다룬 안내 없음",
  "read.screen": "{{name}} 읽음",
  "read.records": "{{who}}: 볼 수 있는 기록 항목 {{n}}개",
  "read.recordsOf": "{{who}}: 볼 수 있는 기록 항목 {{total}}개 중 {{n}}개",
  "read.evalCourse": "{{course}}: 수강생 {{n}}명, 빈 평가가 있는 학생 {{missing}}명",
  "read.evalNone": "내 수업 {{n}}개 · 남은 입력 없음",
  "read.evalSchoolNone": "학교 수업 {{n}}개 · 남은 입력 없음",
  "read.evalByStudent": "「{{student}}」 학생이 듣는 내 멘토 수업 {{n}}개의 평가 현황",
  "read.libraryHits": "학교 자료 {{n}}건",
  "read.creditRules": "규정 {{n}}건",
  "read.webResults": "검색 결과: {{titles}}",
  "read.driveMatches": "맞는 파일 {{n}}개",
  "read.drivePicked": "고른 구글 드라이브 파일 {{n}}개",
  "read.driveFile": "구글 드라이브 「{{name}}」",
  "read.driveFileCut": "구글 드라이브 「{{name}}」 (앞부분만)",
  "read.rowsHit": "조건 맞는 항목 {{n}}개",
  "read.classRecords": "지난 수업 기록 {{n}}건 읽음",
  "read.schoolCourses": "학교 전체 수업 {{n}}개",
  "read.docWritten": "「{{title}}」 {{chars}}자 작성",
  "read.webApp": "「{{title}}」 웹 앱 HTML {{chars}}자",
  "read.webAppVersion": "「{{title}}」 웹 앱 {{version}}판 HTML {{chars}}자",
  "read.scheduleDelete": "「{{title}}」 예약 삭제 제안",
  "read.todosNoneReminders": "할 일 없음. 내 리마인더 {{n}}건(끝내지 않은 것, 다가오는 것 {{upcoming}}건)",
};
