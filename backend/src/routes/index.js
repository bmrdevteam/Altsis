import { router as academies } from "./academies.js";
import { router as ai } from "./ai.js";
import { router as altFormFavorites } from "./altFormFavorites.js";
import { router as altApps } from "./altApps.js";
import { router as altForms } from "./altForms.js";
import { router as altSheetRows } from "./altSheetRows.js";
import { router as quizExams } from "./quizExams.js";
import { router as archives } from "./archives.js";
import { router as boardFavorites } from "./boardFavorites.js";
import { router as boards } from "./boards.js";
import { router as calendarEvents } from "./calendarEvents.js";
import { router as calendarSettings } from "./calendarSettings.js";
import { router as comments } from "./comments.js";
import { router as docs } from "./docs.js";
import { router as docIssues } from "./docIssues.js";
import { router as docRequests } from "./docRequests.js";
import { router as docSettings } from "./docSettings.js";
import { router as chats } from "./chats.js";
import { router as drive } from "./drive.js";
import { router as materials } from "./materials.js";
import { router as attendances } from "./attendances.js";
import { router as enrollments } from "./enrollments.js";
import { router as forms } from "./forms.js";
import { router as goals } from "./goals.js";
import { router as notes } from "./notes.js";
import { router as notifications } from "./notifications.js";
import { router as oauth } from "./oauth.js";
import { router as platform } from "./platform.js";
import { router as posts } from "./posts.js";
import { router as reminders } from "./reminders.js";
import { router as registrations } from "./registrations.js";

import { router as schools } from "./schools.js";
import { router as seasons } from "./seasons.js";
import { router as guests } from "./guests.js";
import { router as shares } from "./shares.js";
import { router as sites } from "./sites.js";
import { router as surveyResponses } from "./surveyResponses.js";
import { router as syllabuses } from "./syllabuses.js";
import { router as templates } from "./templates.js";
import { router as users } from "./users.js";

import { router as files } from "./files.js";
import { router as memos } from "./memos.js";

import { router as themeSettings } from "./themeSettings.js";
import { router as userCalendars } from "./userCalendars.js";
import { router as test } from "./test.js";
import {
  assertSeasonAiAccess,
  executeDispatchSkill,
  registerAlterAgentRunner,
  registerAlterSearchRunner,
  registerChatWeb,
} from "../services/aiSkills.js";
import { runChatAgent } from "../alter/runners/chat/run.js";
import {
  registerConfirmationPort,
  registerDispatchContext,
  registerDispatchExecutor,
  registerDispatchSaver,
} from "../alter/skills/dispatch.js";
import { resolveEvaluationDraftContext } from "../alter/tools/lib/evaluationDraftTarget.js";
import { saveEvaluationDraft } from "../alter/tools/lib/evaluationDraftSave.js";
import { resolveArchiveDraftContext } from "../alter/tools/lib/archiveDraftTarget.js";
import { saveArchiveDraft } from "../alter/tools/lib/archiveDraftSave.js";
import { resolveSyllabusDraftContext } from "../alter/tools/lib/syllabusDraftTarget.js";
import { resolveGradingContext } from "../alter/tools/lib/gradingTarget.js";
import { resolveFormResponseDraftWithForms } from "../alter/tools/lib/formResponseDraftTarget.js";
import { saveSyllabusDraft } from "../alter/tools/lib/syllabusDraftSave.js";
import { resolveImageBrief } from "../alter/tools/lib/imageBrief.js";
import { registerAuditPort } from "../alter/skills/auditPort.js";
import { confirmationMongoPort } from "../services/alterConfirmations.js";
import { registerTaskPort } from "../alter/skills/taskStore.js";
import { taskMongoPort } from "../services/alterTasks.js";
import { recordAlterAudit, startAuditPurge } from "../services/alterAudit.js";
import { startConversationPurge } from "../services/alterConversationPurge.js";
import { startAiChatRetention } from "../services/aiChatRetention.js";
import { runChatWeb } from "../services/alterChatWeb.js";
import generateImageTool from "../alter/tools/defs/generateImage.tool.js";
import { subscribeDomainEvents } from "../alter/runners/event/subscribe.js";
import { getSkill } from "../alter/skills/registry.js";
import { executeSearchSkill } from "../services/alterSearch.js";

registerAlterAgentRunner(runChatAgent);
registerChatWeb(runChatWeb);
registerConfirmationPort(confirmationMongoPort);
registerTaskPort(taskMongoPort);
registerAuditPort(recordAlterAudit);
startAuditPurge();
startConversationPurge();
startAiChatRetention();
for (const skillId of [
  "syllabus-draft",
  "evaluation-draft",
  "archive-draft",
  "document-draft",
  "document-review",
  "form-response-draft",
  "activity-draft",
  "form-draft",
  "deck-draft",
  "sheet-draft",
  "site-draft",
  "assessment-grade",
]) {
  registerDispatchExecutor(skillId, (args) => executeDispatchSkill({ ...args, skillId }));
}
// 화면 밖 수업 평가 초안: 어느 수업·항목인지 서버가 찾는다. 규칙 분기와 use_skill이 같은 길을 탄다.
registerDispatchContext("evaluation-draft", (args) => resolveEvaluationDraftContext(args));
registerDispatchContext("archive-draft", (args) => resolveArchiveDraftContext(args));
registerDispatchContext("syllabus-draft", (args) => resolveSyllabusDraftContext(args));
registerDispatchContext("assessment-grade", (args) => resolveGradingContext(args)); // 규칙·use_skill 모두 응답을 골라 넘김(#2753)
// 응답 초안은 응답 화면의 칸으로만 쓴다. 다른 화면이면 응답 화면 바로가기로 잇게 한다(#829 #830).
registerDispatchContext("form-response-draft", (args) => resolveFormResponseDraftWithForms(args));
// 세특·평가 초안 뒤에 "반영"(저장 없음) 카드 대신 평가 표에 저장하는 확인 카드를 낸다(save_course_evaluations).
registerDispatchSaver("evaluation-draft", (args) => saveEvaluationDraft(args));
registerDispatchSaver("archive-draft", (args) => saveArchiveDraft(args));
registerDispatchSaver("syllabus-draft", (args) => saveSyllabusDraft(args));
// 그림 카드는 짧은 부탁을 자세한 설명으로 다듬고 한 장 값을 함께 보인다. 챗봇·에이전트·이미지 스킬이 같은 길을 탄다.
registerDispatchContext("generate_image", (args) => resolveImageBrief(args));
registerDispatchExecutor("generate_image", async ({ academyId, user, message, seasonId, academy, context }) => {
  const loaded = academy || (seasonId ? (await assertSeasonAiAccess(academyId, user, seasonId, { allowSchool: "member" })).academy : null);
  if (!loaded) {
    return { text: "학원 설정을 확인하지 못했습니다.", draft: null, images: [] };
  }
  const data = await generateImageTool.handler(
    {
      academyId,
      user,
      academy: loaded,
      accessChecked: true,
      mode: "chat",
      image: context?.image, // 비율과 제목(tools/lib/imageBrief.js)
    },
    { prompt: message }
  );
  const images = data.images || [];
  // 도구 결과 글에는 모델용으로 서명 주소가 들어 있다. 사용자에게 바로 보이는 글에서는 뺀다.
  return {
    text: images.length ? "이미지를 만들었습니다." : data.summary || "이미지를 만들지 못했습니다.",
    draft: null,
    images,
  };
});
registerAlterSearchRunner(async (args) => {
  const skill = getSkill("school-search");
  if (!skill || !skill.tools.includes("search_school_data")) {
    const err = new Error("검색 스킬이 연결되지 않았습니다.");
    err.status = 500;
    throw err;
  }
  return executeSearchSkill(args);
});
subscribeDomainEvents();

export const routers = [
  { label: "academies", routes: academies },
  { label: "ai", routes: ai },
  { label: "alt-form-favorites", routes: altFormFavorites },
  { label: "alt-apps", routes: altApps },
  { label: "alt-forms", routes: altForms },
  { label: "alt-sheet-rows", routes: altSheetRows },
  { label: "quiz-exams", routes: quizExams },
  { label: "archives", routes: archives },
  { label: "attendances", routes: attendances },
  { label: "board-favorites", routes: boardFavorites },
  { label: "boards", routes: boards },
  { label: "calendar-events", routes: calendarEvents },
  { label: "calendar-settings", routes: calendarSettings },
  { label: "chats", routes: chats },
  { label: "comments", routes: comments },
  { label: "docs", routes: docs },
  { label: "doc-issues", routes: docIssues },
  { label: "doc-requests", routes: docRequests },
  { label: "doc-settings", routes: docSettings },
  { label: "drive", routes: drive },
  { label: "enrollments", routes: enrollments },
  { label: "forms", routes: forms },
  { label: "goals", routes: goals },
  { label: "materials", routes: materials },
  { label: "notifications", routes: notifications },
  { label: "oauth", routes: oauth },
  { label: "platform", routes: platform },
  { label: "posts", routes: posts },
  { label: "reminders", routes: reminders },
  { label: "notes", routes: notes },
  { label: "registrations", routes: registrations },

  { label: "schools", routes: schools },
  { label: "seasons", routes: seasons },
  { label: "guests", routes: guests },
  { label: "shares", routes: shares },
  { label: "sites", routes: sites },
  { label: "survey-responses", routes: surveyResponses },
  { label: "syllabuses", routes: syllabuses },
  { label: "templates", routes: templates },
  { label: "users", routes: users },
  { label: "files", routes: files },
  { label: "memos", routes: memos },
  { label: "theme-settings", routes: themeSettings },
  { label: "user-calendars", routes: userCalendars },
  ...(process.env.NODE_ENV?.trim() !== "production"
    ? [{ label: "test", routes: test }]
    : []),
];
