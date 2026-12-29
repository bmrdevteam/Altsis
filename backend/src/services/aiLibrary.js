/**
 * AI 라이브러리 CRUD·스킬 동기화
 */
import { logger } from "../log/logger.js";
import { AiLibraryItem, School } from "../models/index.js";
import {
  deleteChunksForItem,
  rebuildChunksForItem,
} from "./aiLibraryChunks.js";
import { fileS3, fileBucket } from "../_s3/fileBucket.js";
import { PROMPT_LIMITS, truncateText } from "./aiPromptPolicy.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { sentenceError } from "../messages/sentences.js";
import {
  LIBRARY_KINDS,
  LIBRARY_SKILL_IDS,
  TEACHER_LIBRARY_ITEM_CAP,
  canCreateLibraryItem,
  canPromoteLibraryItem,
  canReadLibraryItem,
  canWriteLibraryItem,
  isSchoolOfficialVisibility,
  ownerEquals,
  parseSkillTags,
  resolveCreateKind,
  resolveCreateVisibility,
  schoolOfficialMatch,
  visibleListFilter,
} from "./aiLibraryAcl.js";

const MAX_LIBRARY_ITEMS_PER_SKILL = 20;

const throwHttp = (status, message, code) => {
  const err = new Error(message);
  err.status = status;
  err.code = code || message;
  throw err;
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/** 모양이 틀린 id는 조회에 넣지 않는다(캐스팅 오류가 서버 오류로 번진다). 없는 것과 같게 답한다. */
const assertItemId = (itemId) => {
  if (!OBJECT_ID_RE.test(String(itemId ?? ""))) throwHttp(404, __NOT_FOUND("library item"));
};

const defaultAiConfig = () => ({
  permission: { teacher: false, student: false },
  skills: {},
});

const ensureAiConfig = (school) => {
  if (!school.aiConfig) {
    school.aiConfig = defaultAiConfig();
  }
  if (!school.aiConfig.permission) {
    school.aiConfig.permission = { teacher: false, student: false };
  }
  if (!school.aiConfig.skills || typeof school.aiConfig.skills !== "object") {
    school.aiConfig.skills = {};
  }
  return school.aiConfig;
};

const ensureSkillSlot = (aiConfig, skillId) => {
  if (!aiConfig.skills[skillId]) {
    aiConfig.skills[skillId] = {
      instructions: "",
      libraryItemIds: [],
    };
  }
  if (!Array.isArray(aiConfig.skills[skillId].libraryItemIds)) {
    aiConfig.skills[skillId].libraryItemIds = [];
  }
  return aiConfig.skills[skillId];
};

/**
 * 새로 붙일 스킬에 자리가 있는지. 전에는 스킬에 이미 20개가 연결돼 있으면 말없이 빠져,
 * 화면에는 그 스킬이 붙어 보이는데 쓰이지 않았다. 저장하기 전에 거절하고 찬 스킬을 알린다.
 */
export const assertSkillRoom = (school, item, tags, previousTags = []) => {
  if (!isSchoolOfficialVisibility(item?.visibility)) return;
  const had = new Set(previousTags);
  const full = tags.find((skillId) => {
    if (had.has(skillId)) return false;
    const ids = (school?.aiConfig?.skills?.[skillId]?.libraryItemIds || []).map(String);
    return ids.length >= MAX_LIBRARY_ITEMS_PER_SKILL && !ids.includes(String(item._id || ""));
  });
  if (full) throw sentenceError("librarySkillFull", { n: MAX_LIBRARY_ITEMS_PER_SKILL }, { status: 400, skill: full });
};

/**
 * 학교 공식 항목만 스킬 libraryItemIds에 동기화
 * @param {"create"|"update"} [mode]
 * @returns {boolean}
 */
export const syncLibraryItemToSkills = (
  school,
  item,
  mode = "create",
  previousTags = []
) => {
  // 공식이 아니게 되면 모든 스킬 연결을 푼다(#2569): 남은 id 하나 때문에 스킬 설정 저장이 통째로 거절됐다.
  if (!isSchoolOfficialVisibility(item?.visibility)) {
    return item?._id ? unlinkLibraryItemFromSkills(school, item._id) : false;
  }
  const aiConfig = ensureAiConfig(school);
  const itemId = String(item._id);
  // 적용 스킬을 모두 비우면 아래에서 전에 붙인 스킬의 연결만 푼다(예전에는 바로 끝나 연결이 남았다).
  const tags = parseSkillTags(item.skillTags);

  const targetSkills = new Set(tags);
  const prevSkills = new Set(parseSkillTags(previousTags));
  let changed = false;

  for (const skillId of LIBRARY_SKILL_IDS) {
    const slot = ensureSkillSlot(aiConfig, skillId);
    const ids = slot.libraryItemIds.map(String);
    const shouldHave = targetSkills.has(skillId);
    const newlyTagged = shouldHave && !prevSkills.has(skillId);
    const shouldAdd = mode === "create" ? shouldHave : newlyTagged;

    if (shouldAdd && !ids.includes(itemId)) {
      slot.libraryItemIds = [...ids, itemId]; // 상한은 저장 전에 assertSkillRoom이 본다
      changed = true;
    } else if (
      !shouldHave &&
      ids.includes(itemId) &&
      (mode === "create" || prevSkills.has(skillId))
    ) {
      slot.libraryItemIds = ids.filter((id) => id !== itemId);
      changed = true;
    }
  }

  if (changed) {
    school.aiConfig = aiConfig;
    school.markModified("aiConfig");
  }
  return changed;
};

export const unlinkLibraryItemFromSkills = (school, itemId) => {
  if (!school?.aiConfig?.skills) return false;
  const id = String(itemId);
  let changed = false;
  for (const skillId of Object.keys(school.aiConfig.skills)) {
    const cfg = school.aiConfig.skills[skillId];
    if (!cfg?.libraryItemIds?.length) continue;
    const next = cfg.libraryItemIds.filter((x) => String(x) !== id);
    if (next.length !== cfg.libraryItemIds.length) {
      cfg.libraryItemIds = next;
      changed = true;
    }
  }
  if (changed) {
    school.markModified("aiConfig");
  }
  return changed;
};

export const assertSchoolOfficialLibraryIds = async (
  academyId,
  schoolId,
  libraryItemIds
) => {
  if (!libraryItemIds.length) return;
  const count = await AiLibraryItem(academyId).countDocuments({
    _id: { $in: libraryItemIds },
    school: schoolId,
    ...schoolOfficialMatch,
  });
  if (count !== libraryItemIds.length) {
    const err = new Error(FIELD_INVALID("libraryItemIds"));
    err.status = 400;
    throw err;
  }
};

const ownerFields = (user) => ({
  owner: user?._id,
  ownerId: user?.userId || "",
  ownerName: user?.userName || "",
});

const assertTeacherCap = async (academyId, schoolId, userId) => {
  const count = await AiLibraryItem(academyId).countDocuments({
    school: schoolId,
    owner: userId,
    visibility: { $in: ["personal", "shared"] },
  });
  if (count >= TEACHER_LIBRARY_ITEM_CAP) {
    throw sentenceError("libraryTeacherCap", { n: TEACHER_LIBRARY_ITEM_CAP }, { status: 400 });
  }
};

export const listLibraryItems = async ({
  academyId,
  schoolId,
  userId,
  kind,
  visibility,
}) => {
  let filter;
  if (visibility === "school") {
    filter = { school: schoolId, ...schoolOfficialMatch };
  } else if (visibility === "shared") {
    filter = { school: schoolId, visibility: "shared" };
  } else if (visibility === "personal") {
    filter = { school: schoolId, visibility: "personal", owner: userId };
  } else {
    filter = visibleListFilter(schoolId, userId);
  }
  if (LIBRARY_KINDS.includes(kind)) {
    filter.kind = kind;
  }

  return AiLibraryItem(academyId).find(filter).sort({ updatedAt: -1 }).lean();
};

export const getLibraryItem = async ({ academyId, schoolId, userId, itemId }) => {
  assertItemId(itemId);
  const item = await AiLibraryItem(academyId)
    .findOne({ _id: itemId, school: schoolId })
    .lean();
  if (!item || !canReadLibraryItem(item, userId)) {
    throwHttp(404, __NOT_FOUND("library item"));
  }
  return item;
};

export const createLibraryItemDoc = async ({
  academyId,
  school,
  user,
  isStaff,
  body = {},
  fileMeta = null,
}) => {
  const kind = resolveCreateKind(body.kind);
  const visibility = resolveCreateVisibility({
    isStaff,
    visibility: body.visibility,
  });
  if (!canCreateLibraryItem({ isStaff, kind, visibility })) {
    throwHttp(403, PERMISSION_DENIED);
  }
  if (!isStaff) {
    await assertTeacherCap(academyId, school._id, user._id);
  }

  const title = truncateText(
    body.title || fileMeta?.fileName || "제목 없음",
    PROMPT_LIMITS.REFERENCE_TITLE_CHARS
  );
  const content = truncateText(
    body.content || "",
    PROMPT_LIMITS.LIBRARY_CONTENT_CHARS || 200000
  );
  const skillTags = parseSkillTags(body.skillTags);
  assertSkillRoom(school, { visibility }, skillTags);

  const item = await AiLibraryItem(academyId).create({
    school: school._id,
    kind,
    visibility,
    ...ownerFields(user),
    title,
    content,
    skillTags,
    ...(fileMeta || {}),
  });

  if (syncLibraryItemToSkills(school, item, "create")) {
    await school.save();
  }
  try {
    await rebuildChunksForItem(academyId, item);
  } catch (chunkErr) {
    logger.error(chunkErr.message);
  }
  return item;
};

/** 이 사용자가 고칠 수 있는 항목. 없으면 404, 고칠 수 없으면 403. */
export const getWritableLibraryItem = async ({ academyId, school, user, isStaff, itemId }) => {
  assertItemId(itemId);
  const item = await AiLibraryItem(academyId).findOne({ _id: itemId, school: school._id });
  if (!item) throwHttp(404, __NOT_FOUND("library item"));
  if (!canWriteLibraryItem(item, { userId: user._id, isStaff })) throwHttp(403, PERMISSION_DENIED);
  return item;
};

/** 항목을 저장하고 검색 조각을 다시 만든다. patch는 본문·파일 칸. */
export const saveLibraryItemContent = async (academyId, item, patch) => {
  Object.assign(item, patch);
  await item.save();
  try {
    await rebuildChunksForItem(academyId, item);
  } catch (chunkErr) {
    logger.error(chunkErr.message);
  }
  return item;
};

export const updateLibraryItemDoc = async ({
  academyId,
  school,
  user,
  isStaff,
  itemId,
  body = {},
}) => {
  const item = await getWritableLibraryItem({ academyId, school, user, isStaff, itemId });

  // 연결은 학교 공식 항목에만 있다. 공식이 아니던 항목은 태그가 있어도 붙은 적이 없으므로,
  // 공식이 될 때 모든 태그를 새로 붙인다(내 자료를 학교 공식으로 바꾸면 연결되지 않았다).
  const previousTags =
    isSchoolOfficialVisibility(item.visibility) && Array.isArray(item.skillTags) ? item.skillTags.map(String) : [];
  const promote =
    body.visibility === "school" &&
    canPromoteLibraryItem(item, { isStaff });

  if (LIBRARY_KINDS.includes(body.kind)) {
    if (body.kind === "instruction" && !isStaff) {
      throwHttp(403, PERMISSION_DENIED);
    }
    item.kind = body.kind;
  }
  if ("title" in body) {
    item.title = truncateText(
      body.title || "",
      PROMPT_LIMITS.REFERENCE_TITLE_CHARS
    );
  }
  if ("content" in body) {
    item.content = truncateText(
      body.content || "",
      PROMPT_LIMITS.LIBRARY_CONTENT_CHARS || 200000
    );
  }
  if (Array.isArray(body.skillTags) || typeof body.skillTags === "string") {
    item.skillTags = parseSkillTags(body.skillTags);
  }
  if (promote) {
    item.visibility = "school";
  } else if (
    body.visibility === "personal" ||
    body.visibility === "shared"
  ) {
    if (isSchoolOfficialVisibility(item.visibility) && !isStaff) {
      throwHttp(403, PERMISSION_DENIED);
    }
    if (!isStaff && !ownerEquals(item, user._id)) {
      throwHttp(403, PERMISSION_DENIED);
    }
    item.visibility = body.visibility;
  } else if (body.visibility === "school" && !promote) {
    if (!isStaff) throwHttp(403, PERMISSION_DENIED);
    item.visibility = "school";
  }

  assertSkillRoom(school, item, parseSkillTags(item.skillTags), parseSkillTags(previousTags));
  await item.save();
  const syncMode = promote ? "create" : "update";
  if (syncLibraryItemToSkills(school, item, syncMode, previousTags)) {
    await school.save();
  }
  if ("content" in body || "title" in body || "kind" in body) {
    try {
      await rebuildChunksForItem(academyId, item);
    } catch (chunkErr) {
      logger.error(chunkErr.message);
    }
  }
  return item;
};

export const deleteLibraryItemDoc = async ({
  academyId,
  school,
  user,
  isStaff,
  itemId,
}) => {
  const item = await getWritableLibraryItem({ academyId, school, user, isStaff, itemId });

  if (item.fileKey) {
    try {
      await fileS3
        .deleteObject({ Bucket: fileBucket, Key: item.fileKey })
        .promise();
    } catch (s3Err) {
      logger.error("Failed to delete S3 file: " + s3Err.message);
    }
  }

  if (unlinkLibraryItemFromSkills(school, item._id)) {
    await school.save();
  }
  try {
    await deleteChunksForItem(academyId, item._id);
  } catch (chunkErr) {
    logger.error(chunkErr.message);
  }
  await item.deleteOne();
  return { success: true };
};

export const loadSchoolForLibrary = async (academyId, schoolId) => {
  const school = OBJECT_ID_RE.test(String(schoolId ?? ""))
    ? await School(academyId).findById(schoolId)
    : null;
  if (!school) {
    throwHttp(404, __NOT_FOUND("school"));
  }
  return school;
};
