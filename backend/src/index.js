import { app, ready, sessionMiddleware, sessionStore } from "./app.js";
import { initializeWebSocket } from "./utils/webSocket.js";
import { initializeScheduler, setAlterScheduleTick } from "./services/scheduler.js";
import { processDueAlterSchedules } from "./services/alterScheduleRunner.js";
import { migrateExistingPostsToPublic } from "./migrations/postVisibilityPublic.js";
import { migrateSeasonAiToSchool } from "./migrations/migrateSeasonAiToSchool.js";
import { migrateTemplatePublishRequests } from "./migrations/templatePublishRequests.js";
import { startDriveCleanup } from "./services/drive/cleanup.js";
import { startGuestErase } from "./services/guest/erase.js";
import { startUsageLogJob } from "./services/usage/logJob.js";
import { startUsageMeter } from "./services/usage/meter.js";
import { startServiceKeys } from "./services/serviceKeys/store.js";
import { startServiceKeyNotices } from "./services/serviceKeys/due.js";
import { startAwsRole } from "./_s3/awsAuth.js";
import { logger } from "./log/logger.js";
import { installProcessGuards } from "./utils/processGuards.js";

installProcessGuards(logger);

let server = undefined;

/** 요청 하나를 다 받기까지. Node의 처음 값 5분은 느린 회선에서 50MB 자료를 올리기에 짧다. 머리(headersTimeout)는 그대로 60초다. */
const REQUEST_TIMEOUT_MS = 30 * 60 * 1000;

const startServer = async () => {
  await ready();
  // 파일 주소에 서명할 자격과 외부 서비스 키는 요청을 받기 전에 읽어 둔다
  await Promise.all([startServiceKeys(), startAwsRole((err) => logger.error(`aws role credentials failed: ${err.message}`))]);
  server = app.listen(app.get("port"), function () {
    logger.info(`Express server listening on port ${server.address().port}`);
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  initializeWebSocket(server, sessionMiddleware, sessionStore);
  setAlterScheduleTick(() => processDueAlterSchedules());
  await initializeScheduler();
  startDriveCleanup();
  startGuestErase();
  startUsageMeter();
  startUsageLogJob();
  startServiceKeyNotices();
  // 기존 문서 공개 상태 복구 (1회)
  migrateExistingPostsToPublic().catch((err) =>
    logger.error(`Post visibility migration error: ${err.message}`)
  );
  // 시즌 AI 설정 → 학교 aiConfig/라이브러리 이관 (1회)
  migrateSeasonAiToSchool().catch((err) =>
    logger.error(`Season→School AI migration error: ${err.message}`)
  );
  // 옛 템플릿 「공개 요청」 표시 지우기 (#2818, 1회)
  migrateTemplatePublishRequests().catch((err) =>
    logger.error(`Template publish-request cleanup error: ${err.message}`)
  );
};

startServer();

export { server };
