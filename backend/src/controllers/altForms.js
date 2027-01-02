/**
 * AltFormAPI namespace
 * @namespace APIs.AltFormAPI
 * @see TAltForm in {@link Models.AltForm}
 */
import { isSchoolManager } from "../utils/schoolManager.js";
import { listSchoolApprovers, picksFromSchool } from "../services/schoolApprovers.js";
import { outputOf, outputTooLong } from "../utils/activityOutput.js";
import { answerKeyBefore, syncAnswersAfterEdit } from "../services/quizRegrade.js";
import { settleOptions } from "../services/optionIds.js";
import { formForViewer, hasSubmittedForReveal } from "../services/quizReveal.js";
import { boardRoster } from "../services/parentRoster.js";
import { hasStartedExam, settleExpiredAttempts } from "../services/quizExam.js";
import { settleExamSettings } from "../services/quizExamRules.js";
import { fullCounterFormIds } from "../services/formCounterFull.js";
import { rejectedFormIds } from "../services/rejectedForms.js";
import crypto from "crypto";
import { logger } from "../log/logger.js";
import { AltForm, AltFormFavorite, AltSheet, AltSheetOpen, AltSheetRow, CalendarEvent } from "../models/index.js";
import { AltApp } from "../models/AltApp.js";
import { AltAppPublicLink } from "../models/AltAppPublicLink.js";
import { settleFormPeriod } from "../services/formPeriod.js";
import { canManageForm, canModifyForm, getAltBoardRole, hasSubmittedForList, resolveUnreadResponseCount, validateExclusiveFormModes, EXCLUSIVE_FORM_MODES_CODE, applyWeekdayScheduleNormalize, isWeekdayScheduleEnabled, isInOccurrenceWindow, hasSubmittedCurrentOccurrence, getEffectiveTodoCloseAt, isFormMember, canViewAllRows, resolveFormMemberUsers, estimateWeekdayOccurrenceCount, syncWeekdayRequiredCount, conditionClock } from "../services/altForms.js";
import { cloneAltFormToBoard } from "../services/altFormClone.js";
import { receiveBoardActivity } from "../services/boardActivityTransfer.js";
import { exportForTransfer } from "../services/templateConverter/index.js";
import { BOARD_ACTIVITY } from "../constants/templates.js";
import { syncFormCalendar } from "../services/altFormCalendar.js";
import { removeAltForm } from "../services/altFormRemoval.js";
import { findLiveBoard, loadLiveFormBoard } from "../services/liveFormBoard.js";
import { isOnBoardActivityList } from "../services/boardActivityList.js";
import { approvalPublishIssue, buildApprovalAccessOr, sanitizeApprovalGroups } from "../utils/approvalLine.js";
import { normalizeFormMembers, normalizeFormWriters } from "../utils/formAccess.js";
import { aiUseOf } from "../utils/formAiUse.js";
import { isBoardNotificationEnabled } from "../services/notifications.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { boardAccess } from "../services/boardAccess.js";
import { isMaker } from "../services/duty.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import {
  submittedSheetRowFilter,
  splitSheetRows,
} from "../utils/sheetRowQuery.js";
import { isFormFileKey } from "../_s3/formMulter.js";
import { assertNewAiChatFieldsAllowed } from "../services/formAiChat.js";
import { depositOf } from "../services/depositAccount.js";
import { assertEditorsKept } from "../services/fieldEditor.js";
import {
  FIELD_REQUIRED,
  FIELD_INVALID,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { fail, bodyOf } from "../messages/sentences.js";

const isHttpUrl = (url) => {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

/** 필드 배열에 _id가 없는 항목에 자동 생성 + 첨부 key/링크 URL 검증 */
const ensureFieldIds = (fields, academyId) => {
  const academyPrefix = academyId ? `${academyId}/` : "";
  return (fields || []).map((f) => {
    const next = { ...f, _id: f._id || crypto.randomUUID() };
    if (Array.isArray(f.attachments)) {
      next.attachments = f.attachments
        .filter((a) => a && a.originalName && a.key)
        .map((a) => {
          const key = String(a.key);
          if (
            academyPrefix &&
            (!key.startsWith(academyPrefix) || !isFormFileKey(key))
          ) {
            throw Object.assign(new Error("INVALID_ATTACHMENT_KEY"), {
              code: "INVALID_ATTACHMENT_KEY",
            });
          }
          return {
            originalName: String(a.originalName),
            key,
            mimeType: a.mimeType ? String(a.mimeType) : "",
            size: typeof a.size === "number" ? a.size : undefined,
          };
        });
      if (next.attachments.length === 0) delete next.attachments;
    }
    if (Array.isArray(f.links)) {
      next.links = f.links
        .filter((l) => l && l.url && isHttpUrl(l.url))
        .map((l) => ({
          title: l.title ? String(l.title) : "",
          url: String(l.url),
          ogTitle: l.ogTitle ? String(l.ogTitle) : "",
          ogDescription: l.ogDescription ? String(l.ogDescription) : "",
          ogImage:
            l.ogImage && isHttpUrl(l.ogImage) ? String(l.ogImage) : "",
        }));
      if (next.links.length === 0) delete next.links;
    }
    const deposit = depositOf(next);
    if (deposit) next.deposit = deposit;
    else delete next.deposit;
    return next;
  });
};


/**
 * 목록용 메타: responseCount / mySubmitted / unreadResponseCount
 * (카드 N+1 방지를 위해 RAltForms에서 일괄 부착)
 * responseCount·unreadResponseCount는 admin/writer에게만 부착 (응답자·비멤버에게 집계 노출 방지)
 * 퀴즈 정답은 canSeeAnswers가 아니면 공개 설정에 맞춰 뺀다(services/quizReveal.js). isResponder가 아닌 사람(결재자)은 낸 응답을 보는 사람이다.
 */
const enrichFormsWithListMeta = async (
  academyId,
  forms,
  userId,
  { includeResponseCount = false, attachCountsIf, canSeeAnswers = () => false, isResponder = () => true, zone } = {}
) => {
  if (!forms?.length) return [];

  const formIds = forms.map((f) => f._id);

  const [countAgg, myRows, opens, favorites] = await Promise.all([
    includeResponseCount
      ? AltSheetRow(academyId).aggregate([
          {
            $match: {
              form: { $in: formIds },
              ...submittedSheetRowFilter(),
              _respondent: { $ne: null },
              _submittedAt: { $not: { $type: "null" } }, // 값을 넣지 않은 「행 추가」는 응답이 아니다(#2615)
            },
          },
          { $group: { _id: "$form", count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
    AltSheetRow(academyId)
      .find({
        form: { $in: formIds },
        _respondent: userId,
        isActive: true,
      })
      .select("form createdAt _submittedAt isDraft")
      .lean(),
    includeResponseCount
      ? AltSheetOpen(academyId)
          .find({ user: userId, form: { $in: formIds } })
          .select("form lastOpenedAt")
          .lean()
      : Promise.resolve([]),
    AltFormFavorite(academyId)
      .find({ user: userId, form: { $in: formIds } })
      .select("form")
      .lean(),
  ]);

  const favoritedFormIds = new Set(
    (favorites || []).map((f) => f.form.toString())
  );

  const countByForm = new Map(countAgg.map((r) => [r._id.toString(), r.count]));
  const openedAtByForm = new Map((opens || []).map((o) => [o.form.toString(), o.lastOpenedAt]));
  const fullForms = await fullCounterFormIds(AltSheetRow(academyId), forms); // 정원이 찬 활동(#2625)

  let unreadAggByForm = new Map();
  if (includeResponseCount && opens?.length > 0) {
    // 재제출은 createdAt이 유지되므로 updatedAt 기준. 본인 응답은 제외.
    const orClauses = opens
      .filter((o) => o.lastOpenedAt)
      .map((o) => ({
        form: o.form,
        updatedAt: { $gt: o.lastOpenedAt },
      }));
    if (orClauses.length > 0) {
      const unreadAgg = await AltSheetRow(academyId).aggregate([
        {
          $match: {
            ...submittedSheetRowFilter(),
            _respondent: { $nin: [null, userId] },
            $or: orClauses,
          },
        },
        { $group: { _id: "$form", count: { $sum: 1 } } },
      ]);
      unreadAggByForm = new Map(
        unreadAgg.map((r) => [r._id.toString(), r.count])
      );
    }
  }

  const myRowsByForm = new Map();
  for (const row of myRows) {
    const fid = row.form.toString();
    if (!myRowsByForm.has(fid)) myRowsByForm.set(fid, []);
    myRowsByForm.get(fid).push(row);
  }
  const submittedIds = new Set([...myRowsByForm].filter(([, rows]) => splitSheetRows(rows).submittedRows.length).map(([id]) => id));
  const rejectedForms = await rejectedFormIds(AltSheetRow(academyId), forms, userId, submittedIds);

  const appFormIds = forms
    .filter((form) => form.kind === "app")
    .map((form) => form._id);
  const appStatusByForm = new Map();
  const publicFormIds = new Set();
  if (appFormIds.length) {
    const [apps, links] = await Promise.all([
      AltApp(academyId)
        .find({ form: { $in: appFormIds }, isActive: true })
        .select("form status")
        .lean(),
      AltAppPublicLink(academyId)
        .find({
          form: { $in: appFormIds },
          revokedAt: null,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        })
        .select("form")
        .lean(),
    ]);
    for (const app of apps) appStatusByForm.set(String(app.form), app.status);
    for (const link of links) publicFormIds.add(String(link.form));
  }

  return forms.map((form) => {
    const plain = typeof form.toObject === "function" ? form.toObject() : form;
    const id = plain._id.toString();
    const mine = myRowsByForm.get(id) || [];
    const { draftRows, submittedRows } = splitSheetRows(mine);
    const now = new Date();
    const effectiveClose = getEffectiveTodoCloseAt(plain, now, submittedRows, zone);
    const meta = {
      ...formForViewer(plain, { canSeeFull: canSeeAnswers(plain), submitted: !isResponder(plain) || submittedRows.length > 0, now }),
      isFavorited: favoritedFormIds.has(id),
      mySubmitted: hasSubmittedForList(plain, submittedRows, zone),
      myRejected: rejectedForms.has(id),
      counterFull: fullForms.has(id),
      myResponseCount: submittedRows.length,
      myDraftCount: draftRows.length,
      inOccurrenceWindow: isWeekdayScheduleEnabled(plain)
        ? isInOccurrenceWindow(plain, now, zone)
        : undefined,
      submittedCurrentOccurrence: isWeekdayScheduleEnabled(plain)
        ? hasSubmittedCurrentOccurrence(plain, submittedRows, now, zone)
        : undefined,
      occurrenceCloseAt: effectiveClose
        ? effectiveClose instanceof Date
          ? effectiveClose.toISOString()
          : new Date(effectiveClose).toISOString()
        : null,
      ...(plain.kind === "app"
        ? {
            appStatus: appStatusByForm.get(id) || "open",
            appPublic: publicFormIds.has(id),
          }
        : {}),
    };
    if (includeResponseCount && (!attachCountsIf || attachCountsIf(plain))) {
      meta.responseCount = countByForm.get(id) || 0;
      meta.unreadResponseCount = resolveUnreadResponseCount(
        id,
        openedAtByForm,
        unreadAggByForm
      );
    }
    return meta;
  });
};

/**
 * @memberof APIs.AltFormAPI
 * @function CAltForm API
 * @description Alt Form 생성 API (+ AltSheet 자동 생성)
 * @version 1.0.0
 */
export const create = async (req, res) => {
  try {
    for (let field of ["board", "title"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const board = await findLiveBoard(req.user.academyId, req.body.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageForm(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const createSettings = req.body.settings || { allowResubmit: false };
    createSettings.aiUse = aiUseOf(createSettings.aiUse);
    const periodErr = settleFormPeriod(createSettings);
    if (periodErr) return res.status(400).send(periodErr);
    const wsErr = applyWeekdayScheduleNormalize(createSettings);
    if (wsErr.error) {
      return res.status(400).send({ message: wsErr.error, code: wsErr.code });
    }
    syncWeekdayRequiredCount(createSettings, await requestTimeZone(req));
    const modeErr = validateExclusiveFormModes(createSettings);
    if (modeErr) {
      return res.status(400).send({ message: modeErr, code: EXCLUSIVE_FORM_MODES_CODE });
    }

    let fields;
    try {
      fields = settleOptions(new Map(), ensureFieldIds(req.body.fields, req.user.academyId), { sentIds: req.body.sentOptionIds === true }).fields;
    } catch (e) {
      if (e.code === "INVALID_ATTACHMENT_KEY") {
        return res.status(400).send({ message: FIELD_INVALID("attachments") });
      }
      throw e;
    }

    try {
      await assertNewAiChatFieldsAllowed({
        academyId: req.user.academyId,
        user: req.user,
        board,
        previousFields: [],
        nextFields: fields,
        requestedSeasonId: req.body.season,
      });
    } catch (e) {
      if (e.status) {
        return res.status(e.status).send(bodyOf(e));
      }
      throw e;
    }

    if (outputTooLong(req.body.output)) return res.status(400).send({ message: "ACTIVITY_OUTPUT_TOO_LONG" });
    const examErr = settleExamSettings(createSettings, fields);
    if (examErr) return res.status(400).send(examErr);
    const asDraft = "isDraft" in req.body ? !!req.body.isDraft : true; // 기본 비공개
    const lineErr = asDraft ? null : approvalPublishIssue(fields);
    if (lineErr) return res.status(400).send(lineErr);

    const form = await AltForm(req.user.academyId).create({
      board: board._id,
      school: board.school,
      creator: req.user._id,
      creatorId: req.user.userId,
      creatorName: req.user.userName,
      title: req.body.title,
      description: req.body.description || "",
      fields,
      rubrics: Array.isArray(req.body.rubrics) ? req.body.rubrics : [],
      approvalGroups: sanitizeApprovalGroups(req.body.approvalGroups),
      settings: createSettings,
      output: outputOf(req.body.output),
      members: normalizeFormMembers(req.body.members),
      writers: normalizeFormWriters(req.body.writers),
      isDraft: asDraft,
    });

    // AltSheet 자동 생성
    const sheet = await AltSheet(req.user.academyId).create({
      form: form._id,
      board: board._id,
      school: board.school,
      name: form.title,
    });

    form.sheet = sheet._id;
    await form.save();

    // 게시된 양식만 캘린더 동기화
    if (!form.isDraft) {
      syncFormCalendar(req.user.academyId, form, board, req.user).catch((err) =>
        logger.error(`Form calendar sync failed: ${err.message}`)
      );
      emitDomainEvent("form_posted", {
        academyId: req.user.academyId,
        entityType: "altForm",
        entityId: String(form._id),
        actorUserId: String(req.user._id),
        formName: form.title,
        boardName: board.name,
        kind: "post",
        boardId: String(form.board || ""),
        formId: String(form._id),
      });
    }

    return res.status(200).send({ form, sheet });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function RAltForms/RAltForm API
 * @description Alt Form 목록/상세 조회 API
 * @version 1.0.0
 */
export const find = async (req, res) => {
  try {
    /* RAltForm */
    if (req.params._id) {
      const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.params._id);
      if (error) return res.status(error.status).send(bodyOf(error));

      const viewer = await boardAccess(req.user.academyId, board, req.user);
      const role = getAltBoardRole(board, req.user, viewer);
      if (form.isDraft) {
        if (!isMaker(req.user, form.creator)) {
          return res.status(403).send({ message: PERMISSION_DENIED });
        }
      } else if (!isFormMember(form, board, req.user, viewer)) {
        // 역할 없지만 승인자로 지정된 경우 접근 허용
        const accessOr = buildApprovalAccessOr(form, req.user.userId);
        if (accessOr.length === 0) {
          return res.status(403).send({ message: PERMISSION_DENIED });
        }
        const approverQuery = { form: form._id, ...submittedSheetRowFilter() };
        approverQuery.$or = accessOr;
        const approverRowCount = await AltSheetRow(req.user.academyId).countDocuments(approverQuery);
        if (approverRowCount === 0) {
          return res.status(403).send({ message: PERMISSION_DENIED });
        }
      }

      const canSeeFull = canViewAllRows(form, board, req.user, viewer);
      const submitted = !canSeeFull && (!isFormMember(form, board, req.user, viewer) || (await hasSubmittedForReveal(req.user.academyId, req.user._id, form)));
      const examOpen = submitted || canSeeFull || (await hasStartedExam(req.user.academyId, req.user._id, form));
      const schoolApprovers = picksFromSchool(form) ? await listSchoolApprovers(req.user.academyId, board) : undefined;
      const roster = await boardRoster(req.user.academyId, board, req.user);
      return res.status(200).send({ form: roster.form(formForViewer(form, { canSeeFull, submitted, examOpen })), schoolApprovers });
    }

    /* RAltForms */
    if (!("board" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("board") });
    }

    const board = await findLiveBoard(req.user.academyId, req.query.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const viewer = await boardAccess(req.user.academyId, board, req.user);
    const role = getAltBoardRole(board, req.user, viewer);
    const roster = await boardRoster(req.user.academyId, board, req.user);

    const forms = await AltForm(req.user.academyId)
      .find({
        board: board._id,
        isActive: true,
        $or: [
          { isDraft: { $ne: true } },
          { creator: req.user._id },
        ],
      })
      .sort({ createdAt: -1 });

    // 활동 탭 목록 규칙은 Alter 검색과 같은 한 곳(services/boardActivityList.js, #1701).
    const visibleForms = forms.filter((form) => isOnBoardActivityList(form, board, req.user, viewer));
    await Promise.all(visibleForms.map((form) => settleExpiredAttempts(req.user.academyId, form))); // 시간이 끝난 시험부터 낸다(시험이 아니면 읽지 않는다)

    if (!role && visibleForms.length === 0) {
      // 양식이 없으면 빈 배열 반환 (공지사항 등 alt-form이 없는 보드)
      if (forms.length === 0) {
        return res.status(200).send({ forms: [] });
      }
      // 역할 없지만 승인자로 지정된 양식만 반환
      const approverForms = [];
      for (const form of forms) {
        const accessOr = buildApprovalAccessOr(form, req.user.userId);
        if (accessOr.length === 0) continue;
        const approverQuery = { form: form._id, ...submittedSheetRowFilter() };
        approverQuery.$or = accessOr;
        const count = await AltSheetRow(req.user.academyId).countDocuments(approverQuery);
        if (count > 0) approverForms.push(form);
      }
      // 승인자 양식도 없으면 빈 배열 반환 (403 대신)
      const enrichedApprover = await enrichFormsWithListMeta(
        req.user.academyId,
        approverForms,
        req.user._id,
        { includeResponseCount: false, isResponder: () => false, zone: await requestTimeZone(req) }
      );
      return res.status(200).send({ forms: enrichedApprover.map(roster.form) });
    }

    const canSeeAnyCounts = visibleForms.some((form) =>
      canViewAllRows(form, board, req.user, viewer)
    );
    const enriched = await enrichFormsWithListMeta(
      req.user.academyId,
      visibleForms,
      req.user._id,
      {
        zone: await requestTimeZone(req),
        includeResponseCount: canSeeAnyCounts,
        attachCountsIf: (form) =>
          canViewAllRows(form, board, req.user, viewer),
        canSeeAnswers: (form) => canViewAllRows(form, board, req.user, viewer),
      }
    );
    return res.status(200).send({ forms: enriched.map(roster.form) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function RSchoolApprovers API
 * @description 결재자 범위를 「학교」로 할 때 고를 수 있는 사람. 활동을 만들 수 있는 사람만 본다
 * @param {string} req.query.board
 */
export const findSchoolApprovers = async (req, res) => {
  try {
    if (!req.query.board) return res.status(400).send({ message: FIELD_REQUIRED("board") });
    const board = await findLiveBoard(req.user.academyId, req.query.board);
    if (!board) return res.status(404).send({ message: __NOT_FOUND("board") });
    const role = getAltBoardRole(board, req.user, await boardAccess(req.user.academyId, board, req.user));
    if (role !== "admin" && role !== "writer" && !isSchoolManager(req.user, board.school)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    return res.status(200).send({ users: await listSchoolApprovers(req.user.academyId, board) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function UAltForm API
 * @description Alt Form 수정 API
 * @version 1.0.0
 */
export const update = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.params._id);
    if (error) return res.status(error.status).send(bodyOf(error));

    if (!canModifyForm(form, board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    const answersBefore = answerKeyBefore(form);
    let optionRenames;

    if ("title" in req.body) form.title = req.body.title;
    if ("description" in req.body) form.description = req.body.description;
    if ("fields" in req.body) {
      try {
        const nextFields = ensureFieldIds(req.body.fields, req.user.academyId);
        await assertNewAiChatFieldsAllowed({
          academyId: req.user.academyId,
          user: req.user,
          board,
          previousFields: form.fields,
          nextFields,
          requestedSeasonId: req.body.season,
        });
        await assertEditorsKept(AltSheetRow(req.user.academyId), form, nextFields);
        const settled = settleOptions(answersBefore.options, nextFields, { sentIds: req.body.sentOptionIds === true }); // 보기 번호로 정답·표시 조건을 맞춘다(#2676)
        optionRenames = settled.renames;
        form.fields = settled.fields;
      } catch (e) {
        if (e.code === "INVALID_ATTACHMENT_KEY") {
          return res.status(400).send({ message: FIELD_INVALID("attachments") });
        }
        if (e.status) {
          return res.status(e.status).send(bodyOf(e));
        }
        throw e;
      }
    }
    if ("rubrics" in req.body) {
      form.rubrics = Array.isArray(req.body.rubrics) ? req.body.rubrics : [];
      form.markModified("rubrics");
    }
    if ("approvalGroups" in req.body) {
      form.approvalGroups = sanitizeApprovalGroups(req.body.approvalGroups);
      form.markModified("approvalGroups");
    }
    if ("settings" in req.body) {
      const { aiUse, ...sentSettings } = req.body.settings || {};
      Object.assign(form.settings, sentSettings);
      if (aiUse !== undefined) form.settings.aiUse = aiUseOf(aiUse); // null이면 지운다
      // 레거시 필드 정리
      form.settings.maxResponsesPerUser = undefined;
      form.settings.responseInterval = undefined;
      const periodErr = settleFormPeriod(form.settings);
      if (periodErr) return res.status(400).send(periodErr);
      const wsErr = applyWeekdayScheduleNormalize(form.settings);
      if (wsErr.error) {
        return res.status(400).send({ message: wsErr.error, code: wsErr.code });
      }
      syncWeekdayRequiredCount(form.settings, await requestTimeZone(req));
      const modeErr = validateExclusiveFormModes(form.settings);
      if (modeErr) {
        return res.status(400).send({ message: modeErr, code: EXCLUSIVE_FORM_MODES_CODE });
      }
      form.markModified("settings");
    }

    if (outputTooLong(req.body.output)) return res.status(400).send({ message: "ACTIVITY_OUTPUT_TOO_LONG" });
    const examErr = settleExamSettings(form.settings, form.fields);
    if (examErr) return res.status(400).send(examErr);
    if (form.settings?.quizSettings?.exam?.enabled) form.markModified("settings");

    if ("output" in req.body) form.output = outputOf(req.body.output);
    if ("isDraft" in req.body) {
      form.isDraft = !!req.body.isDraft;
    }
    const lineErr = !form.isDraft && ("fields" in req.body || "isDraft" in req.body) ? approvalPublishIssue(form.fields) : null;
    if (lineErr) return res.status(400).send(lineErr);
    if ("members" in req.body) {
      form.members = normalizeFormMembers(req.body.members);
      form.markModified("members");
    }
    if ("writers" in req.body) {
      form.writers = normalizeFormWriters(req.body.writers);
      form.markModified("writers");
    }

    await form.save();
    await syncAnswersAfterEdit(AltSheetRow(req.user.academyId), form, answersBefore, optionRenames, await conditionClock(req.user.academyId, form)); // 고친 보기 글을 낸 응답에(#2648), 정답이 바뀌면 다시 채점(#2621)

    // Sheet 이름 동기화
    if ("title" in req.body) {
      await AltSheet(req.user.academyId).updateOne(
        { form: form._id },
        { name: form.title }
      );
    }

    // 문항을 지워도 이미 받은 답(row.data)은 지우지 않는다. 응답 화면이 「이전 응답」으로 보인다(화면의 OrphanAnswers).

    // 공개면 동기화, 비공개면 일정 제거
    syncFormCalendar(req.user.academyId, form, board, req.user).catch((err) =>
      logger.error(`Form calendar sync failed: ${err.message}`)
    );

    return res.status(200).send({ form });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function DAltForm API
 * @description Alt Form 삭제 API (soft delete, Sheet도 함께)
 * @version 1.0.0
 */
export const remove = async (req, res) => {
  try {
    await removeAltForm(req.user.academyId, req.params._id, req.user);
    return res.status(200).send();
  } catch (err) {
    if (err.status && err.status < 500) {
      return res.status(err.status).send(bodyOf(err));
    }
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function ExportAltForm API
 * @description Alt Form JSON 내보내기 (구조만, 데이터 제외).
 * 응답과 결재자·회람 대상·결재 그룹 구성원·멤버의 사람 정보는 싣지 않는다(services/templateConverter).
 */
export const exportForm = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.params._id);
    if (error) return res.status(error.status).send(bodyOf(error));
    if (!canModifyForm(form, board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 항목을 옮겨 적는 일은 변환기 한 곳이 한다(복제·올리기·템플릿과 같은 목록). 사람 정보는 싣지 않는다.
    const exported = exportForTransfer(BOARD_ACTIVITY, form, "file");

    return res.status(200).send({ formData: exported });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function ImportAltForm API
 * @description Alt Form JSON 가져오기 (새 Form+Sheet 생성).
 * 칸마다 새 id를 붙이고 조건부 표시를 새 id로 잇는다. 파일이 비공개(isDraft)면 비공개로 만든다.
 * 예전에 받아 둔 파일(칸 id·kind·isDraft 없음)도 그대로 받는다.
 */
export const importForm = async (req, res) => {
  try {
    for (let field of ["board", "formData"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const board = await findLiveBoard(req.user.academyId, req.body.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageForm(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const { form, sheet } = await receiveBoardActivity({
      academyId: req.user.academyId,
      board,
      user: req.user,
      portable: req.body.formData,
      zone: await requestTimeZone(req),
      seasonId: req.body.season,
    });

    return res.status(200).send({ form, sheet });
  } catch (err) {
    if (err.status && err.status < 500 && err.body) return res.status(err.status).send(err.body);
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function DuplicateAltForm API
 * @description Alt Form 복제 (구조만, 데이터 없음)
 */
export const duplicate = async (req, res) => {
  try {
    const original = await AltForm(req.user.academyId).findById(req.params._id);
    if (!original || !original.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }

    const board = await findLiveBoard(req.user.academyId, original.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageForm(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    try {
      await assertNewAiChatFieldsAllowed({
        academyId: req.user.academyId,
        user: req.user,
        board,
        previousFields: [],
        nextFields: original.fields,
        requestedSeasonId: req.body.season,
      });
    } catch (e) {
      if (e.status) {
        return res.status(e.status).send(bodyOf(e));
      }
      throw e;
    }

    const { form, sheet } = await cloneAltFormToBoard(
      req.user.academyId,
      original,
      board,
      req.user,
      { keepTitle: false, title: req.body?.title, forceDraft: true } // 복제본은 비공개로 만든다(#2582)
    );

    return res.status(200).send({ form, sheet });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function UAltFormSheetOpened API
 * @description 기록(시트) 열람 시각 upsert — unreadResponseCount 기준점
 */
export const markSheetOpened = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.params._id);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardAccess(req.user.academyId, board, req.user);
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const now = new Date();
    const open = await AltSheetOpen(req.user.academyId).findOneAndUpdate(
      { user: req.user._id, form: form._id },
      {
        $set: {
          lastOpenedAt: now,
          board: board._id,
        },
        $setOnInsert: {
          user: req.user._id,
          form: form._id,
        },
      },
      { upsert: true, new: true }
    );

    return res.status(200).send({
      form: form._id,
      lastOpenedAt: open.lastOpenedAt,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
