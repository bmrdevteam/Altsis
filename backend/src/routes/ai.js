import express from "express";
const router = express.Router();
import { isLoggedIn, isOwAdmin, isAdManager } from "../middleware/auth.js";
import { requireAcademyAlter } from "../middleware/alter.js";
import { requireSeasonSchoolManagerFromBody } from "../middleware/schoolManagerAuth.js";
import { getMyAiUsage } from "../controllers/aiMyUsage.js";
import * as ai from "../controllers/ai.js";
import * as aiLibrary from "../controllers/aiLibrary.js";
import * as pictures from "./pictureHandlers.js";
import * as alterMemory from "./alterMemoryHandlers.js";
import * as alterTask from "./alterTaskHandlers.js";
import * as alterNotice from "./alterNoticeHandlers.js";
import * as alterSchoolMemory from "./alterSchoolMemoryHandlers.js";
import * as alterSharedApp from "./alterSharedAppHandlers.js";
import * as alterCustomSkill from "./alterCustomSkillHandlers.js";
import * as alterChat from "./alterChatHandlers.js";
import { countFormResponseExamples } from "./alterFormExamplesHandler.js";
import { getSkillBasis } from "./alterSkillBasisHandler.js";
import { exportAlterAnswer } from "./alterAnswerExportHandler.js";
import { getAlterImage } from "./alterImageHandler.js";
import * as alterTurn from "./alterTurnHandler.js";
import * as alterAiTask from "./alterAiTaskHandlers.js";
import { makeVoiceMinutes } from "./voiceMinutesHandler.js";
import { resumeTurn } from "./alterTurnResume.js";
import * as alterSchedule from "./alterScheduleHandlers.js";
import * as alterAccessToken from "./alterAccessTokenHandlers.js";
import * as alterOAuthApp from "./alterOAuthAppHandlers.js";
import * as alterConnection from "./alterConnectionHandlers.js";
import { mcpMethodNotAllowed, runMcp } from "./alterMcpHandler.js";
import { listEvalCases, scoreEvalRun } from "./alterEvalCasesHandler.js";
import { getRoutingRun, startRoutingRun } from "./alterEvalRoutingHandler.js";
import { getEvalRun, listEvalModels, listEvalRuns, startEvalRun } from "./alterEvalRunsHandler.js";

//=================================
//             AI / Alter
//=================================

// 키 확인과 모델 목록은 AI를 켜기 전에 소유자가 쓰므로 게이트보다 앞에 둔다.
// Test API key (owner only)
router.post("/test", isOwAdmin, ai.testApiKey);

// List available models (owner | admin)
router.post("/models", isOwAdmin, ai.listModels);

// 외부 AI 클라이언트(MCP). 세션이 아니라 개인 접근 토큰으로 인증하고, 학원 스위치와 접근은 핸들러가 매번 본다.
router.post("/mcp", runMcp);
router.all("/mcp", mcpMethodNotAllowed);

// 구글 캘린더 연결 콜백. 구글이 보내는 요청이라 세션 쿠키(sameSite strict)가 없다. 한 번 쓰는 state와 시작한 브라우저의 쿠키로 사람을 찾는다.
router.get("/alter/connections/google/callback", alterConnection.googleCallback);
// 상태 보기와 끊기는 학원이 Alter를 꺼도 할 수 있어야 한다(저장된 토큰을 거둘 수 있게).
router.get("/alter/connections", isLoggedIn, alterConnection.list);
router.delete("/alter/connections/google", isLoggedIn, alterConnection.removeGoogle);
router.delete("/alter/connections/google-drive", isLoggedIn, alterConnection.removeGoogleDrive);
router.delete("/alter/connections/google-drive/files/:fileId", isLoggedIn, alterConnection.removeDriveFile);
// 감사 로그는 소유자(자기 학원이 따로 없다)와 관리자가 본다. 권한은 서비스가 역할로 가리고,
// 학원이 Alter를 끈 뒤에도 지난 기록은 볼 수 있어야 하므로 게이트보다 앞에 둔다.
router.get("/alter/audits", isLoggedIn, alterChat.getAlterAudits);
// 연결된 AI 앱(OAuth) 보기·끊기도 학원이 Alter를 끈 뒤에 할 수 있어야 한다.
router.get("/alter/oauth-apps", isLoggedIn, alterOAuthApp.list);
router.delete("/alter/oauth-apps/:id", isLoggedIn, alterOAuthApp.remove);

// 아래 경로는 아카데미 Alter(AI + CTRL)가 꺼져 있으면 403이다.
router.use(isLoggedIn, requireAcademyAlter);

// Current user daily AI Alt usage
router.get("/usage/me", isLoggedIn, getMyAiUsage);

// Skill catalog
router.get("/skills", isLoggedIn, ai.listAiSkills);

// Alter prep settings (school library / season fallback)
router.get("/alter/skill-settings", isLoggedIn, alterChat.getAlterSkillSettings);
router.get("/alter/image", isLoggedIn, getAlterImage);
router.get("/alter/skill-basis", isLoggedIn, getSkillBasis);
// 답 내려받기(Word·엑셀). 화면의 답 글을 파일로 바꾸기만 한다.
router.post("/alter/answer-export", isLoggedIn, exportAlterAnswer);
router.get("/alter/eval/cases", isLoggedIn, listEvalCases);
router.post("/alter/eval/score", isLoggedIn, scoreEvalRun);
// 라우터 채점(#872): 학원 키로 서버 안에서 돌리고 숫자만 준다. 관리자만.
router.get("/alter/eval/routing", isLoggedIn, getRoutingRun);
router.post("/alter/eval/routing", isLoggedIn, startRoutingRun);
router.get("/alter/eval/runs", isLoggedIn, listEvalRuns);
router.get("/alter/eval/models", isLoggedIn, listEvalModels);
router.get("/alter/eval/runs/:id", isLoggedIn, getEvalRun);
router.post("/alter/eval/runs", isLoggedIn, startEvalRun);

// Alter library (school official + teacher personal/shared)
router.get("/library", isLoggedIn, aiLibrary.list);
router.post("/library", isLoggedIn, aiLibrary.create);
router.post("/library/upload", isLoggedIn, aiLibrary.upload);
router.post("/library/read-file", isLoggedIn, aiLibrary.readFile);
router.post("/library/:itemId/file", isLoggedIn, aiLibrary.replaceFile);
router.post("/library/:itemId/reread", isLoggedIn, aiLibrary.reread);
router.get("/library/:itemId", isLoggedIn, aiLibrary.findOne);
router.put("/library/:itemId", isLoggedIn, aiLibrary.update);
router.delete("/library/:itemId", isLoggedIn, aiLibrary.remove);
router.get("/library/:itemId/download", isLoggedIn, aiLibrary.download);

// Alter conversation persistence
router.get("/alter/conversations", isLoggedIn, alterChat.listAlterConversations);
router.get("/alter/conversations/active", isLoggedIn, alterChat.getActiveAlterConversation);
router.put("/alter/conversations/active", isLoggedIn, alterChat.setActiveAlterConversation);
router.post("/alter/conversations", isLoggedIn, alterChat.createAlterConversation);
router.post(
  "/alter/conversations/bulk-delete",
  isLoggedIn,
  alterChat.bulkDeleteAlterConversations
);
router.get(
  "/alter/conversations/:id/messages",
  isLoggedIn,
  alterChat.listAlterMessages
);
router.patch(
  "/alter/conversations/:id",
  isLoggedIn,
  alterChat.renameAlterConversation
);
router.delete(
  "/alter/conversations/:id",
  isLoggedIn,
  alterChat.deleteAlterConversation
);

// Alter attachment upload (text extract / image key)
router.post("/alter/attachment", isLoggedIn, alterChat.uploadAlterAttachment);
// 그림 찾기(Pixabay). 키가 없으면 enabled: false
router.get("/pictures", isLoggedIn, pictures.find);
router.get("/pictures/:id", isLoggedIn, pictures.load);
// Alter attachment → form response file field (copy into forms/)
router.post("/alter/attachment/form-file", isLoggedIn, alterChat.copyAlterAttachmentToFormFile);
// 응답 초안 계획 카드: 내가 같은 양식에 낸 응답 가운데 초안이 참고할 건수
router.get("/alter/form-response/examples", isLoggedIn, countFormResponseExamples);

// Alter routines (teacher). Confirm is the only save path for a chat proposal.
router.get("/alter/schedules", isLoggedIn, alterSchedule.list);
router.post("/alter/schedules/confirm", isLoggedIn, alterSchedule.confirm);
router.post("/alter/schedules/proposals/:proposalId/dismiss", isLoggedIn, alterSchedule.dismissProposal);
router.post("/alter/schedules", isLoggedIn, alterSchedule.create);
router.put("/alter/schedules/:id", isLoggedIn, alterSchedule.update);
router.delete("/alter/schedules/:id", isLoggedIn, alterSchedule.remove);
router.post("/alter/schedules/:id/run", isLoggedIn, alterSchedule.runNow);

// Alter unified turn (skill router)
router.post("/alter/confirmations/:id", isLoggedIn, alterChat.postAlterConfirmation);
// Alter 진행 중 작업(#877): 본인 것만. 이어 하기는 POST /alter 본문 resume로 한다.
// 알림의 제안: 고르기와 시작(모델을 부르지 않는다)
router.get("/alter/notice-suggestions", isLoggedIn, alterNotice.list);
router.post("/alter/notice-suggestions/:id", isLoggedIn, alterNotice.start);
router.get("/alter/tasks", isLoggedIn, alterTask.list);
router.post("/alter/tasks/:id/cancel", isLoggedIn, alterTask.cancel);
// Alter 기억: 본인 것만
router.get("/alter/memories", isLoggedIn, alterMemory.list);
router.post("/alter/memories", isLoggedIn, alterMemory.create);
router.put("/alter/memories/:id", isLoggedIn, alterMemory.update);
router.delete("/alter/memories/:id", isLoggedIn, alterMemory.remove);
router.delete("/alter/memories", isLoggedIn, alterMemory.removeAll);
// 학교 맥락(#878): 학교 관리자가 쓰고 그 학교 사용자가 읽는다
router.post("/alter/shared-apps", isLoggedIn, alterSharedApp.create);
router.get("/alter/shared-apps/:id", isLoggedIn, alterSharedApp.open);
router.delete("/alter/shared-apps/:id", isLoggedIn, alterSharedApp.revoke);

router.get("/alter/school-memories", isLoggedIn, alterSchoolMemory.list);
router.post("/alter/school-memories", isLoggedIn, alterSchoolMemory.create);
router.put("/alter/school-memories/:id", isLoggedIn, alterSchoolMemory.update);
router.delete("/alter/school-memories/:id", isLoggedIn, alterSchoolMemory.remove);
// 사용자 정의 Alter 스킬: 학기로 학교를 정한다
router.get("/alter/skills", isLoggedIn, alterCustomSkill.list);
router.post("/alter/skills", isLoggedIn, alterCustomSkill.create);
router.put("/alter/skills/:id", isLoggedIn, alterCustomSkill.update);
router.delete("/alter/skills/:id", isLoggedIn, alterCustomSkill.remove);
router.post("/alter/skills/:id/promote", isLoggedIn, alterCustomSkill.promote);
router.post("/alter/skills/:id/revert", isLoggedIn, alterCustomSkill.revert);

// 외부 AI 연결(MCP)용 개인 접근 토큰
router.get("/alter/access-tokens", isLoggedIn, alterAccessToken.list);
router.post("/alter/access-tokens", isLoggedIn, alterAccessToken.create);
router.delete("/alter/access-tokens/:id", isLoggedIn, alterAccessToken.remove);
// 사용자 본인의 구글 캘린더 연결(콜백은 위, 게이트 앞).
router.post("/alter/connections/google/start", isLoggedIn, alterConnection.startGoogle);
// 사용자 본인의 구글 드라이브(고른 파일만). 콜백은 캘린더와 같은 주소를 쓴다.
router.post("/alter/connections/google-drive/start", isLoggedIn, alterConnection.startGoogleDrive);
router.post("/alter/connections/google-drive/picker", isLoggedIn, alterConnection.openDrivePicker);
router.post("/alter/connections/google-drive/files", isLoggedIn, alterConnection.addDriveFiles);
// 본문에 resume이 있으면 남은 단계 하나를 서버가 만든 메시지로 잇는다(#866).
router.post("/alter", isLoggedIn, resumeTurn, alterTurn.runAlter);
router.post("/alter/stop", isLoggedIn, alterTurn.stopAlter);
router.post("/alter/ai-task/:messageId/answer", isLoggedIn, alterAiTask.answer);

// 말로 받아쓴 글을 회의록으로
router.post("/voice-minutes", isLoggedIn, makeVoiceMinutes);

// Syllabus draft skill (SSE — legacy path alias)
router.post("/syllabus/review", isLoggedIn, ai.reviewSyllabusContent);

// Generate season AI guidelines template (admin/manager)
router.post(
  "/syllabus/guidelines-template",
  isAdManager,
  requireSeasonSchoolManagerFromBody,
  ai.generateGuidelinesTemplate
);


export { router };
