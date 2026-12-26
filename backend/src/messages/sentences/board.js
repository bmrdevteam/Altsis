/** 서버 문장 종류 — board. 쓰는 법과 규칙은 ../sentences.js. 종류를 더하면 프런트 사전 common:srv와 tests/messages/sentences.fixed.js에도 더한다. */
export default {
  readTargetRequired: { code: "READ_TARGET_REQUIRED", ko: () => "읽기 권한 대상을 한 명 이상 선택해주세요." },
  readTargetInvalid: { code: "READ_TARGET_INVALID", ko: () => "읽기 권한 대상이 올바르지 않습니다." },
  readTargetMembersOnly: { code: "READ_TARGET_MEMBERS_ONLY", ko: () => "보드 멤버만 읽기 권한 대상으로 지정할 수 있습니다." },
  seasonNotInSchool: { code: "SEASON_NOT_IN_SCHOOL", ko: () => "시즌이 해당 학교에 속하지 않습니다." },
  defaultBoardNoRename: { code: "DEFAULT_BOARD_NO_RENAME", ko: () => "기본 보드의 이름은 변경할 수 없습니다." },
  inviteSeasonMembersOnly: { code: "INVITE_SEASON_MEMBERS_ONLY", ko: () => "해당 시즌에 등록된 사용자만 초대할 수 있습니다." },
  defaultBoardNoLeave: { code: "DEFAULT_BOARD_NO_LEAVE", ko: () => "기본 보드에서는 탈퇴할 수 없습니다." },
  boardOwnerNoLeave: { code: "BOARD_OWNER_NO_LEAVE", ko: () => "관리자 또는 보드 생성자는 탈퇴할 수 없습니다." },
  defaultBoardNoDelete: { code: "DEFAULT_BOARD_NO_DELETE", ko: () => "기본 보드는 삭제할 수 없습니다." },
  surveyPostNeedsSurvey: { code: "SURVEY_POST_NEEDS_SURVEY", ko: () => "설문 게시글은 최소 1개의 설문이 필요합니다." },
  surveyHasResponses: { code: "SURVEY_HAS_RESPONSES", ko: ({ title }) => `이미 응답이 있는 설문("${title}")을 삭제할 수 없습니다.` },
  surveyHasResponsesUntitled: { code: "SURVEY_HAS_RESPONSES_UNTITLED", ko: () => "이미 응답이 있는 설문(\"설문\")을 삭제할 수 없습니다." },
  shareOnlyPublicSite: { code: "SHARE_ONLY_PUBLIC_SITE", ko: () => "공개한 홈페이지만 공유할 수 있습니다." },
  docHasSource: { code: "DOC_HAS_SOURCE", ko: () => "시트나 홈페이지로 만든 문서입니다. 문서 화면에서 열어 고쳐 주세요." },
  publicDocNoDelete: { code: "PUBLIC_DOC_NO_DELETE", ko: () => "공개 중인 문서는 비공개로 전환한 뒤 삭제할 수 있습니다." },
};
