/**
 * 사용자 정의 Alter 스킬: 교사가 만든 절차문과 허용 읽기 도구.
 * 학교는 요청 값으로 받지 않고 학기에서 정한다. 공개 범위와 고치기 권한은 AI 라이브러리 규칙을 따른다.
 * 남이 만든 절차문은 실행할 때 믿을 수 없는 입력으로 다룬다. 여기서는 저장할 글만 정리하고 거른다.
 */

import { AlterError } from "../alter/core/errors.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { resolveCustomSkillAccess } from "../alter/policy/access.js";
import { CUSTOM_SKILL_TOOLS, isCustomSkillTool } from "../alter/skills/customSkillTools.js";
import { skillPromptWarnings } from "../alter/skills/customSkillWarnings.js";
import { getTool } from "../alter/tools/registry.js";
import { AlterCustomSkill } from "../models/index.js";
import {
  canCreateLibraryItem,
  canPromoteLibraryItem,
  canReadLibraryItem,
  canWriteLibraryItem,
} from "./aiLibraryAcl.js";

export const CUSTOM_SKILL_LIMITS = Object.freeze({
  perUser: 20,
  name: 40,
  when: 200,
  prompt: 2000,
  tools: 6,
  versions: 10,
});

const VISIBILITIES = ["personal", "shared", "school"];

const invalid = (message) => new AlterError("INVALID_INPUT", 400, message);
const denied = () => new AlterError("PERMISSION_DENIED", 403, "이 스킬을 다룰 권한이 없습니다.");
const notFound = () => new AlterError("NOT_FOUND", 404, "스킬을 찾을 수 없습니다.");

const INVISIBLE_RE = /[​-‏‪-‮⁠-⁤﻿­]/g;

/** 한 줄 글: 정규화, 보이지 않는 문자 제거, 공백 하나로. */
const oneLine = (value) =>
  String(value || "")
    .normalize("NFC")
    .replace(INVISIBLE_RE, "")
    .replace(/\s+/g, " ")
    .trim();

/** 절차문: 줄바꿈은 살리고 줄마다 정리한다. 빈 줄은 하나만 남긴다. */
const multiLine = (value) =>
  String(value || "")
    .normalize("NFC")
    .replace(INVISIBLE_RE, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/**
 * 저장할 값 정리. 이름·절차문은 필수, 도구는 허용 목록 안에서 1~6개.
 * 연락처·이메일·주민번호가 든 글은 저장하지 않는다.
 */
export const checkCustomSkillInput = (input = {}) => {
  const name = oneLine(input.name);
  const when = oneLine(input.when);
  const prompt = multiLine(input.prompt);
  if (!name) throw invalid("스킬 이름이 필요합니다.");
  if (name.length > CUSTOM_SKILL_LIMITS.name) {
    throw invalid(`스킬 이름은 ${CUSTOM_SKILL_LIMITS.name}자까지입니다.`);
  }
  if (when.length > CUSTOM_SKILL_LIMITS.when) {
    throw invalid(`쓰는 때는 ${CUSTOM_SKILL_LIMITS.when}자까지입니다.`);
  }
  if (!prompt) throw invalid("절차가 필요합니다.");
  if (prompt.length > CUSTOM_SKILL_LIMITS.prompt) {
    throw invalid(`절차는 ${CUSTOM_SKILL_LIMITS.prompt}자까지입니다.`);
  }
  if ([name, when, prompt].some((text) => maskSensitiveText(text).masked)) {
    throw invalid("연락처·이메일·주민번호는 스킬에 넣지 않습니다.");
  }
  const raw = Array.isArray(input.tools) ? input.tools : [];
  const tools = [...new Set(raw.map((tool) => String(tool || "").trim()).filter(Boolean))];
  if (!tools.length) throw invalid("도구를 하나 이상 고르세요.");
  if (tools.length > CUSTOM_SKILL_LIMITS.tools) {
    throw invalid(`도구는 ${CUSTOM_SKILL_LIMITS.tools}개까지 고를 수 있습니다.`);
  }
  if (tools.some((tool) => !isCustomSkillTool(tool))) {
    throw invalid("고를 수 없는 도구가 있습니다.");
  }
  return { name, when, prompt, tools };
};

/** 학기로 학교와 역할을 정한다. 판정은 policy의 resolveCustomSkillAccess 한 곳이다. */
export const loadCustomSkillAccess = async ({ academyId, user, seasonId }, deps = {}) => {
  const { schoolId, isStaff } = await resolveCustomSkillAccess(academyId, user, seasonId, deps);
  return { schoolId, isStaff, userId: user._id, userName: user.userName || "" };
};

const validId = (id) => {
  const text = String(id || "");
  if (!/^[a-f0-9]{24}$/i.test(text)) throw notFound();
  return text;
};

/** 판 기록은 고칠 수 있는 사람에게만, 새것부터 보인다. */
const projectVersions = (doc) =>
  (doc.versions || [])
    .slice()
    .reverse()
    .map((version) => ({
      _id: String(version._id),
      name: version.name || "",
      when: version.when || "",
      prompt: version.prompt || "",
      tools: (version.tools || []).slice(),
      savedAt: version.savedAt || null,
      savedByName: version.savedByName || "",
    }));

const project = (doc, access) => {
  const canEdit = canWriteLibraryItem(doc, access);
  return {
    _id: String(doc._id),
    visibility: doc.visibility,
    name: doc.name,
    when: doc.when,
    prompt: doc.prompt,
    tools: doc.tools.slice(),
    ownerName: doc.ownerName,
    editorName: doc.editorName || doc.ownerName || "",
    mine: String(doc.owner) === String(access.userId),
    canEdit,
    canPromote: canPromoteLibraryItem(doc, access),
    // 숨은 지시로 보이는 말. 저장은 막지 않고, 쓰는 사람 모두에게 보인다.
    warnings: skillPromptWarnings(doc),
    versions: canEdit ? projectVersions(doc) : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

/** 이 학교의 공식·공유 스킬과 본인 개인 스킬. */
export const listCustomSkills = async (academyId, access) => {
  const docs = await AlterCustomSkill(academyId)
    .find({
      school: access.schoolId,
      $or: [
        { visibility: { $in: ["school", "shared"] } },
        { visibility: "personal", owner: access.userId },
      ],
    })
    .sort({ visibility: 1, createdAt: -1 })
    .lean();
  return docs.filter((doc) => canReadLibraryItem(doc, access.userId)).map((doc) => project(doc, access));
};

/** 이 학교에서 읽을 수 있는 스킬 하나. 없거나 못 읽으면 404. */
export const getCustomSkill = async (academyId, access, id) => {
  const doc = await AlterCustomSkill(academyId)
    .findOne({ _id: validId(id), school: access.schoolId })
    .lean();
  if (!doc || !canReadLibraryItem(doc, access.userId)) throw notFound();
  return doc;
};

const nameKey = (name) => oneLine(name).toLowerCase();

/**
 * 한 사람이 같은 학교에 같은 이름의 스킬을 둘 두지 않는다. 목록과 칩에서 구분할 수 없게 된다.
 * 다른 사람의 스킬과는 이름이 같아도 된다(목록에 만든 사람이 함께 보인다).
 */
const assertSkillNameFree = async (academyId, { ownerId, schoolId, name, exceptId }) => {
  const mine = await AlterCustomSkill(academyId)
    .find({ owner: ownerId, school: schoolId })
    .select("name")
    .lean();
  const taken = mine.some(
    (doc) => String(doc._id) !== String(exceptId || "") && nameKey(doc.name) === nameKey(name)
  );
  if (taken) {
    throw new AlterError(
      "SKILL_DUPLICATE",
      409,
      "같은 이름의 스킬이 이미 있습니다. 다른 이름을 써 주세요."
    );
  }
};

export const createCustomSkill = async (academyId, access, input = {}) => {
  const visibility = VISIBILITIES.includes(input.visibility) ? input.visibility : "personal";
  if (!canCreateLibraryItem({ isStaff: access.isStaff, visibility })) throw denied();
  const fields = checkCustomSkillInput(input);
  await assertSkillNameFree(academyId, {
    ownerId: access.userId,
    schoolId: access.schoolId,
    name: fields.name,
  });
  const count = await AlterCustomSkill(academyId).countDocuments({ owner: access.userId });
  if (count >= CUSTOM_SKILL_LIMITS.perUser) {
    throw new AlterError(
      "LIMIT_REACHED",
      409,
      `스킬은 한 사람당 ${CUSTOM_SKILL_LIMITS.perUser}개까지 만들 수 있습니다.`
    );
  }
  const doc = await AlterCustomSkill(academyId).create({
    ...fields,
    school: access.schoolId,
    visibility,
    owner: access.userId,
    ownerName: access.userName,
    editorName: access.userName,
  });
  // 동시에 여러 번 만들면 위 개수 확인을 함께 지나갈 수 있다. 넘친 것은 지우고 알린다.
  const after = await AlterCustomSkill(academyId).countDocuments({ owner: access.userId });
  if (after > CUSTOM_SKILL_LIMITS.perUser) {
    await AlterCustomSkill(academyId).deleteOne({ _id: doc._id });
    throw new AlterError(
      "LIMIT_REACHED",
      409,
      `스킬은 한 사람당 ${CUSTOM_SKILL_LIMITS.perUser}개까지 만들 수 있습니다.`
    );
  }
  return project(doc.toObject(), access);
};

const sameContent = (a, b) =>
  a.name === b.name &&
  (a.when || "") === (b.when || "") &&
  a.prompt === b.prompt &&
  (a.tools || []).join("\n") === (b.tools || []).join("\n");

/** 지금 내용을 판 하나로. 언제·누가 저장한 내용인지 함께 남긴다. */
const snapshotOf = (doc) => ({
  name: doc.name,
  when: doc.when || "",
  prompt: doc.prompt,
  tools: (doc.tools || []).slice(),
  savedAt: doc.updatedAt || doc.createdAt || new Date(),
  savedByName: doc.editorName || doc.ownerName || "",
});

const changedMeanwhile = () =>
  new AlterError(
    "SKILL_CHANGED",
    409,
    "그사이 다른 곳에서 이 스킬을 고쳤습니다. 목록을 새로 불러온 뒤 다시 고쳐 주세요."
  );

/**
 * 내용을 바꾸고 바뀌기 전 내용을 판 기록에 쌓는다. 내용이 같으면 그대로 둔다.
 * 읽은 뒤 다른 곳에서 고쳤으면(updatedAt이 달라졌으면) 덮어쓰지 않는다.
 */
const replaceContent = async (academyId, access, doc, fields) => {
  if (sameContent(doc, fields)) return project(doc, access);
  // 관리자가 남의 공유 스킬을 고칠 때도 그 스킬 주인의 이름들과 견준다.
  await assertSkillNameFree(academyId, {
    ownerId: doc.owner,
    schoolId: access.schoolId,
    name: fields.name,
    exceptId: doc._id,
  });
  const saved = await AlterCustomSkill(academyId)
    .findOneAndUpdate(
      { _id: doc._id, school: access.schoolId, updatedAt: doc.updatedAt },
      {
        $set: { ...fields, editorName: access.userName || "" },
        $push: { versions: { $each: [snapshotOf(doc)], $slice: -CUSTOM_SKILL_LIMITS.versions } },
      },
      { new: true }
    )
    .lean();
  if (saved) return project(saved, access);
  await getCustomSkill(academyId, access, doc._id);
  throw changedMeanwhile();
};

/** 내용만 고친다. 공개 범위는 바꾸지 않는다(올리기는 promote). */
export const updateCustomSkill = async (academyId, access, id, input = {}) => {
  const doc = await getCustomSkill(academyId, access, id);
  if (!canWriteLibraryItem(doc, access)) throw denied();
  const fields = checkCustomSkillInput(input);
  return replaceContent(academyId, access, doc, fields);
};

/**
 * 이전 판으로 되돌린다. 되돌리기 전 내용도 판 기록에 남으므로 되돌리기를 다시 되돌릴 수 있다.
 * 그사이 고를 수 없게 된 도구는 빼고, 지금 규칙으로 다시 검사한다.
 */
export const revertCustomSkill = async (academyId, access, id, versionId) => {
  const doc = await getCustomSkill(academyId, access, id);
  if (!canWriteLibraryItem(doc, access)) throw denied();
  const version = (doc.versions || []).find((item) => String(item._id) === String(versionId || ""));
  if (!version) throw new AlterError("NOT_FOUND", 404, "되돌릴 판을 찾을 수 없습니다.");
  const fields = checkCustomSkillInput({
    name: version.name,
    when: version.when,
    prompt: version.prompt,
    tools: (version.tools || []).filter(isCustomSkillTool),
  });
  return replaceContent(academyId, access, doc, fields);
};

export const deleteCustomSkill = async (academyId, access, id) => {
  const doc = await getCustomSkill(academyId, access, id);
  if (!canWriteLibraryItem(doc, access)) throw denied();
  await AlterCustomSkill(academyId).deleteOne({ _id: doc._id, school: access.schoolId });
};

/** 공유 스킬을 학교 공식으로 올린다. 학교 관리자만. */
export const promoteCustomSkill = async (academyId, access, id) => {
  const doc = await getCustomSkill(academyId, access, id);
  if (!canPromoteLibraryItem(doc, access)) throw denied();
  const saved = await AlterCustomSkill(academyId)
    .findOneAndUpdate(
      { _id: doc._id, school: access.schoolId, visibility: "shared" },
      { $set: { visibility: "school" } },
      { new: true }
    )
    .lean();
  if (!saved) throw notFound();
  return project(saved, access);
};

/** 화면에서 고를 도구 목록. */
export const customSkillToolOptions = () =>
  CUSTOM_SKILL_TOOLS.map((name) => ({ name, label: getTool(name)?.meta?.title || name }));

/**
 * 채팅 턴에서 쓸 스킬 하나. 이 학교 것이고 이 사용자가 읽을 수 있어야 한다.
 * 다른 학교, 남의 개인 스킬, 없는 id는 모두 404로 같게 답한다.
 */
export const loadCustomSkillForTurn = async ({ academyId, userId, schoolId, id }) => {
  if (!schoolId) throw notFound();
  const doc = await getCustomSkill(academyId, { schoolId, userId }, id);
  // 실행에는 판 기록이 필요 없다.
  const rest = { ...doc };
  delete rest.versions;
  return rest;
};
