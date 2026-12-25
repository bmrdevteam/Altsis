/**
 * 옛 「공개 요청」 표시 지우기(#2818). 공개 요청·소유자 승인 절차가 없어져(누구나 「전체」로 바로 저장한다)
 * 템플릿에 남은 요청 표시(publishRequestedAt)만 지운다. 템플릿과 그 범위(「아카데미」)는 그대로 둔다.
 * 표시가 남아 있어도 목록과 화면은 정상이다(서버가 읽지도 내보내지도 않는다). 이것은 뒷정리이고, 한 번만 돈다.
 */
import { conn, isConnected } from "../_database/mongodb/index.js";
import { logger } from "../log/logger.js";
import { clearPublishRequests } from "../services/templates.js";

const MIGRATION_KEY = "2026-12-25-template-publish-requests-cleared";
const WAIT_STEP_MS = 200;

const waitForMongo = async (timeoutMs = 30000) => {
  const started = Date.now();
  while (!isConnected) {
    if (Date.now() - started > timeoutMs) throw new Error("MongoDB connection timeout");
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
  }
};

export const migrateTemplatePublishRequests = async () => {
  await waitForMongo();
  if (!conn.root?.db) {
    logger.warn("Template publish-request cleanup skipped: no root connection");
    return;
  }
  const migrations = conn.root.db.collection("_migrations");
  if (await migrations.findOne({ key: MIGRATION_KEY })) return;
  const cleared = await clearPublishRequests();
  await migrations.insertOne({ key: MIGRATION_KEY, ranAt: new Date(), cleared });
  logger.info(`Template publish-request cleanup done: ${cleared} templates`);
};
