/**
 * 서버가 만드는 알림 글의 종류 표.
 *
 * 저장되는 글(category·title·description)은 지금까지와 같은 한국어다 — Alter가 저장된 글을 그대로 읽고,
 * 한국어 화면·메일도 그 글을 쓴다. 옆에 `i18n`(칸마다 `{ key, params }`)을 덧붙여, 영어를 쓰는 사람에게는
 * 사전으로 다시 그린다. 키는 프런트 사전 영역 "notice"(frontend/src/i18n/locales/<언어>/notice.json) 안의 경로다.
 *
 * - 문장 표(NOTICE_SENTENCES): 키마다 값 이름과 `ko(params)`. `ko`는 ko 사전에 값을 끼운 것과 같은 글자여야 한다(시험이 본다).
 * - 종류 표(notices): 호출부가 쓰는 종류마다 칸을 묶어 `{ category, title, description, i18n }`을 만든다.
 * - 값(params)에는 이름·제목처럼 사용자가 쓴 글만 넣는다. 「이전 단계」 같은 기본 낱말과 「N차 승인」은 키를 가른다.
 * - 사용자가 쓴 글(사유·메모·일정 설명)과 키를 못 붙이는 경우는 `i18n` 없이 저장된 글만 둔다.
 */
import {
  approvalNotificationTitle,
  firstShortTextAnswer,
  sanitizeTitleSnippet,
} from "../utils/approvalLine.js";
import { parseAutoStepLabel } from "../utils/autoStepLabel.js";

const fixed = (text) => ({ params: [], ko: () => text });
const sentence = (params, ko) => ({ params, ko });

export const NOTICE_SENTENCES = Object.freeze({
  "cat.classInvitation": fixed("수업 초대"),
  "cat.classCancellation": fixed("수업 취소"),
  "cat.classApproval": fixed("수업 승인"),
  "cat.classApprovalCancel": fixed("수업 승인 취소"),
  "cat.board": fixed("보드"),
  "cat.approval": fixed("승인"),
  "cat.circulation": fixed("회람"),
  "cat.document": fixed("문서"),
  "cat.schedule": fixed("일정"),
  "cat.reminder": fixed("리마인더"),
  "cat.altUsage": fixed("AI 사용량"),
  "cat.serviceKey": fixed("키 관리"),

  "class.invited.title": sentence(["classTitle"], (p) => `「${p.classTitle}」 수업에 초대되었습니다`),
  "class.invited.description": sentence(["userName", "classTitle"], (p) => `${p.userName}님이 「${p.classTitle}」 수업에 초대하였습니다.`),
  "class.inviteCancelled.title": sentence(["classTitle"], (p) => `「${p.classTitle}」 수업 초대가 취소되었습니다`),
  "class.inviteCancelled.description": sentence(["userName", "classTitle"], (p) => `${p.userName}님이 「${p.classTitle}」 수업 초대를 취소하였습니다.`),
  "class.approved.title": sentence(["classTitle"], (p) => `「${p.classTitle}」 수업이 승인되었습니다`),
  "class.approved.description": sentence(["userName", "classTitle"], (p) => `${p.userName}님이 「${p.classTitle}」 수업을 승인하였습니다.`),
  "class.approvalCancelled.title": sentence(["classTitle"], (p) => `「${p.classTitle}」 수업 승인이 취소되었습니다`),
  "class.approvalCancelled.description": sentence(["userName", "classTitle"], (p) => `${p.userName}님이 「${p.classTitle}」 수업 승인을 취소하였습니다.`),

  "post.new.title": sentence(["title"], (p) => `[새 게시글] ${p.title}`),
  "post.new.description": sentence(["boardName"], (p) => `「${p.boardName}」에 새 게시글이 등록되었습니다.`),
  "board.invited.title": sentence(["boardName"], (p) => `「${p.boardName}」 보드에 초대되었습니다`),
  "board.invited.description": sentence(["userName", "boardName"], (p) => `${p.userName}님이 「${p.boardName}」 보드에 초대했습니다.`),

  "approval.title.request": sentence(["head"], (p) => `${p.head} · 승인 요청`),
  "approval.title.circulation": sentence(["head"], (p) => `${p.head} · 회람`),
  "approval.title.approved": sentence(["head"], (p) => `${p.head} · 승인됨`),
  "approval.title.rejected": sentence(["head"], (p) => `${p.head} · 반려됨`),
  "approval.title.approvalReopened": sentence(["head"], (p) => `${p.head} · 최종 승인 취소`),
  "approval.title.requestWithdrawn": sentence(["head"], (p) => `${p.head} · 승인 요청 철회`),
  "approval.title.stepApproved": sentence(["head", "step"], (p) => `${p.head} · 「${p.step}」 단계 완료`),
  "approval.title.stepApprovedNth": sentence(["head", "n"], (p) => `${p.head} · 「${p.n}차 승인」 단계 완료`),
  "approval.title.stepApprovedDefault": sentence(["head"], (p) => `${p.head} · 이전 단계 완료`),
  "approval.title.stepCancelled": sentence(["head", "step"], (p) => `${p.head} · 「${p.step}」 단계 취소`),
  "approval.title.stepCancelledNth": sentence(["head", "n"], (p) => `${p.head} · 「${p.n}차 승인」 단계 취소`),
  "approval.title.stepCancelledDefault": sentence(["head"], (p) => `${p.head} · 이전 단계 취소`),

  "approval.desc.requestedBy": sentence(["userName", "step"], (p) => `${p.userName}님이 「${p.step}」 단계의 결재를 요청했습니다.`),
  "approval.desc.requestedByNth": sentence(["userName", "n"], (p) => `${p.userName}님이 「${p.n}차 승인」 단계의 결재를 요청했습니다.`),
  "approval.desc.requestedByDefault": sentence(["userName"], (p) => `${p.userName}님이 결재를 요청했습니다.`),
  "approval.desc.circulated": sentence(["userName"], (p) => `${p.userName}님이 문서를 회람했습니다.`),
  "approval.desc.nextWaiting": sentence(["step"], (p) => `다음: 「${p.step}」 단계 대기`),
  "approval.desc.nextWaitingNth": sentence(["n"], (p) => `다음: 「${p.n}차 승인」 단계 대기`),
  "approval.desc.nextWaitingDefault": fixed("다음 단계 결재 대기"),
  "approval.desc.needed": sentence(["step"], (p) => `「${p.step}」 단계의 결재가 필요합니다.`),
  "approval.desc.neededNth": sentence(["n"], (p) => `「${p.n}차 승인」 단계의 결재가 필요합니다.`),
  "approval.desc.neededDefault": fixed("결재가 필요합니다."),
  "approval.desc.returned": sentence(["step"], (p) => `결재가 「${p.step}」 단계로 돌아갔습니다.`),
  "approval.desc.returnedNth": sentence(["n"], (p) => `결재가 「${p.n}차 승인」 단계로 돌아갔습니다.`),
  "approval.desc.returnedDefault": fixed("결재가 이전 단계로 돌아갔습니다."),
  "approval.desc.withdrawn": sentence(["step"], (p) => `「${p.step}」 단계의 결재 요청이 철회되었습니다.`),
  "approval.desc.withdrawnNth": sentence(["n"], (p) => `「${p.n}차 승인」 단계의 결재 요청이 철회되었습니다.`),
  "approval.desc.withdrawnDefault": fixed("결재 요청이 철회되었습니다."),

  "form.reminder.title": sentence(["formTitle"], (p) => `${p.formTitle} - 응답 요청`),
  "form.reminder.description": fixed("아직 응답하지 않은 양식이 있습니다."),
  "form.reminder.due": sentence(["month", "day", "time"], (p) => `마감은 ${p.month}월 ${p.day}일 ${p.time}입니다. 아직 내지 않았으면 제출해 주세요.`),
  "form.deadline.titleToday": sentence(["formTitle"], (p) => `${p.formTitle} · 오늘 마감`),
  "form.deadline.titleTomorrow": sentence(["formTitle"], (p) => `${p.formTitle} · 내일 마감`),
  "form.deadline.description": sentence(["total", "missing"], (p) => `${p.total}명 중 ${p.missing}명이 아직 내지 않았습니다.`),
  "form.followup.title": sentence(["formTitle"], (p) => `${p.formTitle} · 제출 요청 결과`),
  "form.followup.description": sentence(["asked", "answered"], (p) => `요청한 ${p.asked}명 중 ${p.answered}명이 냈습니다.`),
  "form.followup.all": sentence(["asked"], (p) => `요청한 ${p.asked}명이 모두 냈습니다.`),
  "doc.request.title": sentence(["userName", "formTitle"], (p) => `${p.userName} ${p.formTitle} 발급 결재 요청`.trim()),
  "doc.request.titleNoName": sentence(["formTitle"], (p) => ` ${p.formTitle} 발급 결재 요청`.trim()),
  "schedule.start.title": sentence(["title"], (p) => `[일정 시작] ${p.title}`),
  "schedule.start.description": fixed("일정이 시작되었습니다."),
  "schedule.reminder.title": sentence(["minutes", "title"], (p) => `[${p.minutes}분 전] ${p.title}`),
  "alt.usageWarning.title": fixed("이번 달 Alt를 80% 넘게 썼습니다"),
  "alt.usageWarning.description": sentence(["used", "limit"], (p) => `${p.limit} Alt 중 ${p.used} Alt를 썼습니다. 다 쓰면 다음 달 1일까지 Alter가 멈춥니다.`),

  "serviceKey.due.title": sentence(["name"], (p) => `${p.name} 키를 바꿀 때입니다`),
  "serviceKey.due.description": sentence(["changeOn"], (p) => `바꿀 날: ${p.changeOn}`),
  "alter.run.title": fixed("예약 실행"),
  "alter.run.readStudents": fixed("학생 정보를 읽은 실행이라 결과는 Alter 대화에서 확인해 주세요."),
});

const isValue = (value) => typeof value === "string" || typeof value === "number";

/** 문장 하나: 저장할 글과, 값이 모두 글·수일 때만 키. */
const say = (key, params = {}) => {
  const text = NOTICE_SENTENCES[key].ko(params);
  return Object.values(params).every(isValue) ? { text, ref: { key, params } } : { text };
};
/** 사용자가 쓴 글 등 키 없이 그대로 두는 글. */
const asIs = (text) => ({ text });

/**
 * 결재 단계 이름이 들어가는 문장. 이름이 없으면 기본 낱말 문장(…Default), 순서로 붙은 이름(「N차 승인」·"Approval step N",
 * utils/autoStepLabel.js)이면 …Nth, 그 밖에는 지은 이름을 값으로.
 * 영어 꼴 이름은 저장되는 글을 바꾸지 않는다(이름이 든 옛 글 그대로). 키만 …Nth로 붙여 다른 언어로 그릴 때 그 언어의 기본 이름이 된다.
 * 단계 이름은 「담임」일 수도 「1차 승인」일 수도 있어 뒤에 「승인」을 붙이지 않고 「단계」로 받는다(「1차 승인」승인을 요청…이 됐다).
 */
const stepSay = (base, label, extra = {}) => {
  if (!label) return say(`${base}Default`, extra);
  const auto = parseAutoStepLabel(label);
  const named = say(base, { ...extra, step: label });
  if (!auto) return named;
  const nth = say(`${base}Nth`, { ...extra, n: auto.n });
  return auto.form === "ko" ? nth : { ...nth, text: named.text };
};

const STEP_TITLE_KINDS = new Set(["stepApproved", "stepCancelled"]);
/** 결재 알림 제목. 글은 approvalNotificationTitle 그대로이고, 키로 만든 글이 그것과 같을 때만 키를 붙인다(양식 이름이 비어 「양식」이 된 제목은 키 없음). */
export const approvalTitleSay = (form, rowData, kind, stepLabel) => {
  const text = approvalNotificationTitle(form, rowData, kind, stepLabel || undefined);
  const head = firstShortTextAnswer(form, rowData) || sanitizeTitleSnippet(form?.title);
  if (!head) return asIs(text);
  const base = `approval.title.${kind}`;
  const made = STEP_TITLE_KINDS.has(kind) ? stepSay(base, stepLabel, { head }) : say(base, { head });
  return made.text === text ? made : asIs(text);
};

const FIELDS = ["category", "title", "description"];
/** 칸 묶음 → sendAutoNotification에 펼쳐 넣는 `{ category, title, description, i18n? }`. */
const fields = (parts) => {
  const out = {};
  const i18n = {};
  for (const field of FIELDS) {
    const part = parts[field];
    if (!part) continue;
    out[field] = part.text;
    if (part.ref) i18n[field] = part.ref;
  }
  if (Object.keys(i18n).length > 0) out.i18n = i18n;
  return out;
};

const approvalCat = () => say("cat.approval");

/** 알림 종류. 종류마다 받는 값은 사용자 글(이름·제목·사유)과 원본 자료뿐이다. */
export const notices = Object.freeze({
  classInvited: ({ classTitle, userName }) =>
    fields({ category: say("cat.classInvitation"), title: say("class.invited.title", { classTitle }), description: say("class.invited.description", { userName, classTitle }) }),
  classInviteCancelled: ({ classTitle, userName }) =>
    fields({ category: say("cat.classCancellation"), title: say("class.inviteCancelled.title", { classTitle }), description: say("class.inviteCancelled.description", { userName, classTitle }) }),
  classApproved: ({ classTitle, userName }) =>
    fields({ category: say("cat.classApproval"), title: say("class.approved.title", { classTitle }), description: say("class.approved.description", { userName, classTitle }) }),
  classApprovalCancelled: ({ classTitle, userName }) =>
    fields({ category: say("cat.classApprovalCancel"), title: say("class.approvalCancelled.title", { classTitle }), description: say("class.approvalCancelled.description", { userName, classTitle }) }),
  newPost: ({ boardName, postTitle }) =>
    fields({ category: asIs(boardName), title: say("post.new.title", { title: postTitle }), description: say("post.new.description", { boardName }) }),
  boardInvited: ({ boardName, userName }) =>
    fields({ category: say("cat.board"), title: say("board.invited.title", { boardName }), description: say("board.invited.description", { userName, boardName }) }),

  /** 제출 직후 첫 승인자에게. */
  approvalRequestedBy: ({ form, rowData, userName, stepLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "request"), description: stepSay("approval.desc.requestedBy", stepLabel, { userName }) }),
  circulated: ({ form, rowData, userName }) =>
    fields({ category: say("cat.circulation"), title: approvalTitleSay(form, rowData, "circulation"), description: say("approval.desc.circulated", { userName }) }),
  /** 최종 승인·반려. 사유는 쓴 사람의 글이다. */
  approvalResult: ({ form, rowData, approved, reason }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, approved ? "approved" : "rejected"), description: asIs(reason || "") }),
  approvalStepApproved: ({ form, rowData, actedLabel, nextLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "stepApproved", actedLabel), description: stepSay("approval.desc.nextWaiting", nextLabel) }),
  /** 앞 단계가 끝나 다음 승인자에게. */
  approvalNeeded: ({ form, rowData, stepLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "request"), description: stepSay("approval.desc.needed", stepLabel) }),
  approvalReopened: ({ form, rowData, stepLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "approvalReopened"), description: stepSay("approval.desc.returned", stepLabel) }),
  approvalStepCancelled: ({ form, rowData, stepLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "stepCancelled", stepLabel), description: stepSay("approval.desc.returned", stepLabel) }),
  approvalRequestWithdrawn: ({ form, rowData, nextLabel }) =>
    fields({ category: approvalCat(), title: approvalTitleSay(form, rowData, "requestWithdrawn"), description: stepSay("approval.desc.withdrawn", nextLabel) }),
  /** 제출 요청. message는 보내는 교사가 쓴 글이라 키가 없다. due({ month, day, time })는 남은 마감(utils/formNoticeTimes.js dueParts). */
  formReminder: ({ formTitle, message, due }) =>
    fields({
      category: say("cat.board"),
      title: say("form.reminder.title", { formTitle }),
      description: message ? asIs(message) : due ? say("form.reminder.due", due) : say("form.reminder.description"),
    }),
  /** 교사에게: 마감이 다가온 활동에 아직 안 낸 사람이 있다(services/formNotices.js). */
  formDeadline: ({ formTitle, today, total, missing }) =>
    fields({
      category: say("cat.board"),
      title: say(today ? "form.deadline.titleToday" : "form.deadline.titleTomorrow", { formTitle }),
      description: say("form.deadline.description", { total, missing }),
    }),
  /** 제출 요청을 보낸 교사에게: 요청한 사람 가운데 몇 명이 냈는지. */
  formFollowup: ({ formTitle, asked, answered }) =>
    fields({
      category: say("cat.board"),
      title: say("form.followup.title", { formTitle }),
      description: answered < asked ? say("form.followup.description", { asked, answered }) : say("form.followup.all", { asked }),
    }),

  /** 문서 발급 신청: 결재 요청. 용도는 신청자의 글이다. */
  docApprovalRequested: ({ targetName, formTitle, purpose }) =>
    fields({
      category: say("cat.document"),
      title: targetName ? say("doc.request.title", { userName: targetName, formTitle }) : say("doc.request.titleNoName", { formTitle }),
      description: asIs(purpose || ""),
    }),
  docResult: ({ formTitle, approved, reason }) =>
    fields({ category: say("cat.document"), title: approvalTitleSay({ title: formTitle }, {}, approved ? "approved" : "rejected"), description: asIs(reason || "") }),

  scheduleStart: ({ title, description }) =>
    fields({ category: say("cat.schedule"), title: say("schedule.start.title", { title }), description: description ? asIs(description) : say("schedule.start.description") }),
  eventReminder: ({ minutes, title, description }) =>
    fields({ category: say("cat.reminder"), title: say("schedule.reminder.title", { minutes, title }), description: asIs(description || "") }),
  /** 사용자가 만든 리마인더: 제목·메모는 그 사람의 글이다. */
  reminder: ({ title, memo }) => fields({ category: say("cat.reminder"), title: asIs(title), description: asIs(memo || "") }),
  /** 학원의 이번 달 Alt가 한도의 80%를 넘음(ctrlUsageNotice.js). */
  altUsageWarning: ({ used, limit }) =>
    fields({ category: say("cat.altUsage"), title: say("alt.usageWarning.title"), description: say("alt.usageWarning.description", { used, limit }) }),
  /** 소유자가 적어 둔 키 바꿀 날이 다가옴(serviceKeys/due.js). */
  serviceKeyDue: ({ name, changeOn }) =>
    fields({ category: say("cat.serviceKey"), title: say("serviceKey.due.title", { name }), description: say("serviceKey.due.description", { changeOn }) }),
  /** Alter 예약·이벤트 실행 결과. 요약은 Alter가 쓴 글이라 키가 없다. */
  alterRun: ({ title, readStudents, summary }) =>
    fields({ category: asIs("Alter"), title: title ? asIs(title) : say("alter.run.title"), description: readStudents ? say("alter.run.readStudents") : asIs(summary) }),
});
