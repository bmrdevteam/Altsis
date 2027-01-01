/**
 * 알림 종류 표: 저장되는 한국어 글은 옮기기 전과 글자 하나 다르지 않고, 붙인 키는 모두 사전에 있다.
 */
import fs from "fs";
import path from "path";
import { NOTICE_SENTENCES, approvalTitleSay, notices } from "../../src/notices/catalog.js";
import { fillNotice, lookupNotice } from "../../src/notices/render.js";
import { NOTICE_LOCALES } from "../../src/data/noticeLocales.generated.js";
import { approvalNotificationTitle } from "../../src/utils/approvalLine.js";

const localeFile = (locale) =>
  path.join(process.cwd(), "../frontend/src/i18n/locales", locale, "notice.json");
const source = Object.fromEntries(
  ["ko", "en"].map((locale) => [locale, JSON.parse(fs.readFileSync(localeFile(locale), "utf8"))])
);

const flatKeys = (node, prefix = "") =>
  Object.entries(node).flatMap(([name, value]) =>
    typeof value === "string" ? [`${prefix}${name}`] : flatKeys(value, `${prefix}${name}.`)
  );
const varsOf = (template) => [...template.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();
const SAMPLE = { n: "2", minutes: 15 };
const sampleParams = (names) => Object.fromEntries(names.map((name) => [name, SAMPLE[name] ?? `<${name}>`]));

const form = { title: "체험학습 신청서", fields: [] };
const ref = (key, params = {}) => ({ key, params });

/** 종류마다: 넣는 값 → 저장되는 글(옮기기 전 호출부의 템플릿을 그대로 적은 것)과 붙는 키. */
const CASES = [
  ["classInvited", { classTitle: "미적분", userName: "김하늘" },
    { category: "수업 초대", title: "「미적분」 수업에 초대되었습니다", description: "김하늘님이 「미적분」 수업에 초대하였습니다." },
    { category: ref("cat.classInvitation"), title: ref("class.invited.title", { classTitle: "미적분" }), description: ref("class.invited.description", { userName: "김하늘", classTitle: "미적분" }) }],
  ["classInviteCancelled", { classTitle: "미적분", userName: "김하늘" },
    { category: "수업 취소", title: "「미적분」 수업 초대가 취소되었습니다", description: "김하늘님이 「미적분」 수업 초대를 취소하였습니다." },
    { category: ref("cat.classCancellation"), title: ref("class.inviteCancelled.title", { classTitle: "미적분" }), description: ref("class.inviteCancelled.description", { userName: "김하늘", classTitle: "미적분" }) }],
  ["classApproved", { classTitle: "미적분", userName: "김하늘" },
    { category: "수업 승인", title: "「미적분」 수업이 승인되었습니다", description: "김하늘님이 「미적분」 수업을 승인하였습니다." },
    { category: ref("cat.classApproval"), title: ref("class.approved.title", { classTitle: "미적분" }), description: ref("class.approved.description", { userName: "김하늘", classTitle: "미적분" }) }],
  ["classApprovalCancelled", { classTitle: "미적분", userName: "김하늘" },
    { category: "수업 승인 취소", title: "「미적분」 수업 승인이 취소되었습니다", description: "김하늘님이 「미적분」 수업 승인을 취소하였습니다." },
    { category: ref("cat.classApprovalCancel"), title: ref("class.approvalCancelled.title", { classTitle: "미적분" }), description: ref("class.approvalCancelled.description", { userName: "김하늘", classTitle: "미적분" }) }],
  ["newPost", { boardName: "1학년 공지", postTitle: "소풍 안내" },
    { category: "1학년 공지", title: "[새 게시글] 소풍 안내", description: "「1학년 공지」에 새 게시글이 등록되었습니다." },
    { title: ref("post.new.title", { title: "소풍 안내" }), description: ref("post.new.description", { boardName: "1학년 공지" }) }],
  ["boardInvited", { boardName: "1학년 공지", userName: "김하늘" },
    { category: "보드", title: "「1학년 공지」 보드에 초대되었습니다", description: '김하늘님이 「1학년 공지」 보드에 초대했습니다.' },
    { category: ref("cat.board"), title: ref("board.invited.title", { boardName: "1학년 공지" }), description: ref("board.invited.description", { userName: "김하늘", boardName: "1학년 공지" }) }],
  ["approvalRequestedBy", { form, rowData: {}, userName: "김하늘", stepLabel: "1차 승인" },
    { category: "승인", title: "체험학습 신청서 · 승인 요청", description: "김하늘님이 「1차 승인」 단계의 결재를 요청했습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.request", { head: "체험학습 신청서" }), description: ref("approval.desc.requestedByNth", { userName: "김하늘", n: "1" }) }],
  ["approvalRequestedBy", { form, rowData: {}, userName: "김하늘", stepLabel: "담임" },
    { category: "승인", title: "체험학습 신청서 · 승인 요청", description: "김하늘님이 「담임」 단계의 결재를 요청했습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.request", { head: "체험학습 신청서" }), description: ref("approval.desc.requestedBy", { userName: "김하늘", step: "담임" }) }],
  ["approvalRequestedBy", { form, rowData: {}, userName: "김하늘", stepLabel: undefined },
    { category: "승인", title: "체험학습 신청서 · 승인 요청", description: "김하늘님이 결재를 요청했습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.request", { head: "체험학습 신청서" }), description: ref("approval.desc.requestedByDefault", { userName: "김하늘" }) }],
  ["circulated", { form, rowData: {}, userName: "김하늘" },
    { category: "회람", title: "체험학습 신청서 · 회람", description: "김하늘님이 문서를 회람했습니다." },
    { category: ref("cat.circulation"), title: ref("approval.title.circulation", { head: "체험학습 신청서" }), description: ref("approval.desc.circulated", { userName: "김하늘" }) }],
  ["approvalResult", { form, rowData: {}, approved: true, reason: "" },
    { category: "승인", title: "체험학습 신청서 · 승인됨", description: "" },
    { category: ref("cat.approval"), title: ref("approval.title.approved", { head: "체험학습 신청서" }) }],
  ["approvalResult", { form, rowData: {}, approved: false, reason: "서류 부족" },
    { category: "승인", title: "체험학습 신청서 · 반려됨", description: "서류 부족" },
    { category: ref("cat.approval"), title: ref("approval.title.rejected", { head: "체험학습 신청서" }) }],
  ["approvalStepApproved", { form, rowData: {}, actedLabel: "1차 승인", nextLabel: "교장" },
    { category: "승인", title: "체험학습 신청서 · 「1차 승인」 단계 완료", description: "다음: 「교장」 단계 대기" },
    { category: ref("cat.approval"), title: ref("approval.title.stepApprovedNth", { head: "체험학습 신청서", n: "1" }), description: ref("approval.desc.nextWaiting", { step: "교장" }) }],
  ["approvalStepApproved", { form, rowData: {}, actedLabel: undefined, nextLabel: undefined },
    { category: "승인", title: "체험학습 신청서 · 이전 단계 완료", description: "다음 단계 결재 대기" },
    { category: ref("cat.approval"), title: ref("approval.title.stepApprovedDefault", { head: "체험학습 신청서" }), description: ref("approval.desc.nextWaitingDefault") }],
  ["approvalStepApproved", { form, rowData: {}, actedLabel: "담임", nextLabel: "2차 승인" },
    { category: "승인", title: "체험학습 신청서 · 「담임」 단계 완료", description: "다음: 「2차 승인」 단계 대기" },
    { category: ref("cat.approval"), title: ref("approval.title.stepApproved", { head: "체험학습 신청서", step: "담임" }), description: ref("approval.desc.nextWaitingNth", { n: "2" }) }],
  ["approvalNeeded", { form, rowData: {}, stepLabel: "2차 승인" },
    { category: "승인", title: "체험학습 신청서 · 승인 요청", description: "「2차 승인」 단계의 결재가 필요합니다." },
    { category: ref("cat.approval"), title: ref("approval.title.request", { head: "체험학습 신청서" }), description: ref("approval.desc.neededNth", { n: "2" }) }],
  ["approvalNeeded", { form, rowData: {}, stepLabel: "" },
    { category: "승인", title: "체험학습 신청서 · 승인 요청", description: "결재가 필요합니다." },
    { category: ref("cat.approval"), title: ref("approval.title.request", { head: "체험학습 신청서" }), description: ref("approval.desc.neededDefault") }],
  ["approvalReopened", { form, rowData: {}, stepLabel: "교장" },
    { category: "승인", title: "체험학습 신청서 · 최종 승인 취소", description: "결재가 「교장」 단계로 돌아갔습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.approvalReopened", { head: "체험학습 신청서" }), description: ref("approval.desc.returned", { step: "교장" }) }],
  ["approvalStepCancelled", { form, rowData: {}, stepLabel: undefined },
    { category: "승인", title: "체험학습 신청서 · 이전 단계 취소", description: "결재가 이전 단계로 돌아갔습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.stepCancelledDefault", { head: "체험학습 신청서" }), description: ref("approval.desc.returnedDefault") }],
  ["approvalStepCancelled", { form, rowData: {}, stepLabel: "3차 승인" },
    { category: "승인", title: "체험학습 신청서 · 「3차 승인」 단계 취소", description: "결재가 「3차 승인」 단계로 돌아갔습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.stepCancelledNth", { head: "체험학습 신청서", n: "3" }), description: ref("approval.desc.returnedNth", { n: "3" }) }],
  ["approvalRequestWithdrawn", { form, rowData: {}, nextLabel: "교장" },
    { category: "승인", title: "체험학습 신청서 · 승인 요청 철회", description: "「교장」 단계의 결재 요청이 철회되었습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.requestWithdrawn", { head: "체험학습 신청서" }), description: ref("approval.desc.withdrawn", { step: "교장" }) }],
  ["approvalRequestWithdrawn", { form, rowData: {}, nextLabel: undefined },
    { category: "승인", title: "체험학습 신청서 · 승인 요청 철회", description: "결재 요청이 철회되었습니다." },
    { category: ref("cat.approval"), title: ref("approval.title.requestWithdrawn", { head: "체험학습 신청서" }), description: ref("approval.desc.withdrawnDefault") }],
  ["formReminder", { formTitle: "급식 설문" },
    { category: "보드", title: "급식 설문 - 응답 요청", description: "아직 응답하지 않은 양식이 있습니다." },
    { category: ref("cat.board"), title: ref("form.reminder.title", { formTitle: "급식 설문" }), description: ref("form.reminder.description") }],
  ["formReminder", { formTitle: "급식 설문", due: { month: 12, day: 30, time: "17:00" } },
    { category: "보드", title: "급식 설문 - 응답 요청", description: "마감은 12월 30일 17:00입니다. 아직 내지 않았으면 제출해 주세요." },
    { category: ref("cat.board"), title: ref("form.reminder.title", { formTitle: "급식 설문" }), description: ref("form.reminder.due", { month: 12, day: 30, time: "17:00" }) }],
  ["formReminder", { formTitle: "급식 설문", message: "내일 급식 회의에 써요.", due: { month: 12, day: 30, time: "17:00" } },
    { category: "보드", title: "급식 설문 - 응답 요청", description: "내일 급식 회의에 써요." },
    { category: ref("cat.board"), title: ref("form.reminder.title", { formTitle: "급식 설문" }) }],
  ["formDeadline", { formTitle: "광합성 퀴즈", today: false, total: 24, missing: 4 },
    { category: "보드", title: "광합성 퀴즈 · 내일 마감", description: "24명 중 4명이 아직 내지 않았습니다." },
    { category: ref("cat.board"), title: ref("form.deadline.titleTomorrow", { formTitle: "광합성 퀴즈" }), description: ref("form.deadline.description", { total: 24, missing: 4 }) }],
  ["formDeadline", { formTitle: "광합성 퀴즈", today: true, total: 24, missing: 4 },
    { category: "보드", title: "광합성 퀴즈 · 오늘 마감", description: "24명 중 4명이 아직 내지 않았습니다." },
    { category: ref("cat.board"), title: ref("form.deadline.titleToday", { formTitle: "광합성 퀴즈" }), description: ref("form.deadline.description", { total: 24, missing: 4 }) }],
  ["formFollowup", { formTitle: "광합성 퀴즈", asked: 4, answered: 3 },
    { category: "보드", title: "광합성 퀴즈 · 제출 요청 결과", description: "요청한 4명 중 3명이 냈습니다." },
    { category: ref("cat.board"), title: ref("form.followup.title", { formTitle: "광합성 퀴즈" }), description: ref("form.followup.description", { asked: 4, answered: 3 }) }],
  ["formFollowup", { formTitle: "광합성 퀴즈", asked: 4, answered: 4 },
    { category: "보드", title: "광합성 퀴즈 · 제출 요청 결과", description: "요청한 4명이 모두 냈습니다." },
    { category: ref("cat.board"), title: ref("form.followup.title", { formTitle: "광합성 퀴즈" }), description: ref("form.followup.all", { asked: 4 }) }],
  ["docApprovalRequested", { targetName: "이바다", formTitle: "재학증명서", purpose: "장학금 신청" },
    { category: "문서", title: "이바다 재학증명서 발급 결재 요청", description: "장학금 신청" },
    { category: ref("cat.document"), title: ref("doc.request.title", { userName: "이바다", formTitle: "재학증명서" }) }],
  ["docApprovalRequested", { targetName: undefined, formTitle: "재학증명서", purpose: undefined },
    { category: "문서", title: "재학증명서 발급 결재 요청", description: "" },
    { category: ref("cat.document"), title: ref("doc.request.titleNoName", { formTitle: "재학증명서" }) }],
  ["docResult", { formTitle: "재학증명서", approved: true, reason: undefined },
    { category: "문서", title: "재학증명서 · 승인됨", description: "" },
    { category: ref("cat.document"), title: ref("approval.title.approved", { head: "재학증명서" }) }],
  ["docResult", { formTitle: "", approved: false, reason: "대상 아님" },
    { category: "문서", title: "양식 · 반려됨", description: "대상 아님" },
    { category: ref("cat.document") }],
  ["scheduleStart", { title: "교직원 회의", description: "" },
    { category: "일정", title: "[일정 시작] 교직원 회의", description: "일정이 시작되었습니다." },
    { category: ref("cat.schedule"), title: ref("schedule.start.title", { title: "교직원 회의" }), description: ref("schedule.start.description") }],
  ["scheduleStart", { title: "교직원 회의", description: "3층 회의실" },
    { category: "일정", title: "[일정 시작] 교직원 회의", description: "3층 회의실" },
    { category: ref("cat.schedule"), title: ref("schedule.start.title", { title: "교직원 회의" }) }],
  ["eventReminder", { minutes: 15, title: "교직원 회의", description: undefined },
    { category: "리마인더", title: "[15분 전] 교직원 회의", description: "" },
    { category: ref("cat.reminder"), title: ref("schedule.reminder.title", { minutes: 15, title: "교직원 회의" }) }],
  ["reminder", { title: "약 먹기", memo: "" },
    { category: "리마인더", title: "약 먹기", description: "" },
    { category: ref("cat.reminder") }],
  ["altUsageWarning", { used: "81", limit: "100" },
    { category: "AI 사용량", title: "이번 달 Alt를 80% 넘게 썼습니다", description: "100 Alt 중 81 Alt를 썼습니다. 다 쓰면 다음 달 1일까지 Alter가 멈춥니다." },
    { category: ref("cat.altUsage"), title: ref("alt.usageWarning.title"), description: ref("alt.usageWarning.description", { used: "81", limit: "100" }) }],
  ["serviceKeyDue", { name: "Pixabay", changeOn: "2027-01-15" },
    { category: "키 관리", title: "Pixabay 키를 바꿀 때입니다", description: "바꿀 날: 2027-01-15" },
    { category: ref("cat.serviceKey"), title: ref("serviceKey.due.title", { name: "Pixabay" }), description: ref("serviceKey.due.description", { changeOn: "2027-01-15" }) }],
  ["alterRun", { title: "", readStudents: true, summary: "요약" },
    { category: "Alter", title: "예약 실행", description: "학생 정보를 읽은 실행이라 결과는 Alter 대화에서 확인해 주세요." },
    { title: ref("alter.run.title"), description: ref("alter.run.readStudents") }],
  ["alterRun", { title: "아침 브리핑", readStudents: false, summary: "오늘 일정 3건" },
    { category: "Alter", title: "아침 브리핑", description: "오늘 일정 3건" },
    undefined],
];

describe("알림 종류 표", () => {
  test.each(CASES)("%s: 저장되는 글과 키", (kind, input, text, i18n) => {
    const { i18n: gotI18n, ...gotText } = notices[kind](input);
    expect(gotText).toEqual(text);
    expect(gotI18n).toEqual(i18n);
  });

  test("모든 종류를 시험이 다룬다", () => {
    expect([...new Set(CASES.map(([kind]) => kind))].sort()).toEqual(Object.keys(notices).sort());
  });

  test("붙은 키로 ko 사전을 끼우면 저장된 글과 같고, en 사전에도 있다", () => {
    for (const [kind, input] of CASES) {
      const made = notices[kind](input);
      for (const [field, part] of Object.entries(made.i18n || {})) {
        expect(fillNotice(lookupNotice("ko", part.key), part.params)).toBe(made[field]);
        expect(typeof lookupNotice("en", part.key)).toBe("string");
      }
    }
  });

  test("영어 꼴 기본 단계 이름(Approval step N): 저장 글은 그대로이고 키만 …Nth로 붙는다", () => {
    const label = "Approval step 2";
    const needed = notices.approvalNeeded({ form, rowData: {}, stepLabel: label });
    expect(needed.description).toBe("「Approval step 2」 단계의 결재가 필요합니다.");
    expect(needed.i18n.description).toEqual(ref("approval.desc.neededNth", { n: "2" }));
    const approved = notices.approvalStepApproved({ form, rowData: {}, actedLabel: "Approval step 1", nextLabel: label });
    expect(approved.title).toBe("체험학습 신청서 · 「Approval step 1」 단계 완료");
    expect(approved.i18n.title).toEqual(ref("approval.title.stepApprovedNth", { head: "체험학습 신청서", n: "1" }));
    expect(approved.description).toBe("다음: 「Approval step 2」 단계 대기");
    expect(approved.i18n.description).toEqual(ref("approval.desc.nextWaitingNth", { n: "2" }));
    // 영어로 그리면 한국어 꼴로 저장된 이름과 같은 글이 된다.
    const korean = notices.approvalNeeded({ form, rowData: {}, stepLabel: "2차 승인" });
    expect(fillNotice(lookupNotice("en", needed.i18n.description.key), needed.i18n.description.params)).toBe(
      fillNotice(lookupNotice("en", korean.i18n.description.key), korean.i18n.description.params)
    );
    for (const kind of ["stepApproved", "stepCancelled"]) {
      expect(approvalTitleSay(form, {}, kind, label).text).toBe(approvalNotificationTitle(form, {}, kind, label));
    }
  });

  test("결재 제목은 approvalNotificationTitle과 같은 글자다", () => {
    const kinds = ["request", "circulation", "approved", "rejected", "stepApproved", "stepCancelled", "approvalReopened", "requestWithdrawn"];
    const forms = [form, { title: "", fields: [] }, { title: "  " }, null];
    for (const kind of kinds) {
      for (const label of [undefined, "", "2차", "2차 승인", "담임"]) {
        for (const f of forms) {
          const made = approvalTitleSay(f, {}, kind, label);
          expect(made.text).toBe(approvalNotificationTitle(f, {}, kind, label));
          if (!f?.title?.trim()) expect(made.ref).toBeUndefined();
          else expect(fillNotice(lookupNotice("ko", made.ref.key), made.ref.params)).toBe(made.text);
        }
      }
    }
  });
});

describe("문장 표와 사전", () => {
  const keys = Object.keys(NOTICE_SENTENCES).sort();

  // `chrome` 묶음은 알림 종류가 아니라 푸시·메일 틀의 문구다(notices/chrome.js, chrome.test.js가 본다).
  const noticeKeys = (dict) => flatKeys(dict).filter((key) => !key.startsWith("chrome.")).sort();
  test("문장 표의 키와 ko·en 사전의 키가 같다", () => {
    expect(noticeKeys(source.ko)).toEqual(keys);
    expect(noticeKeys(source.en)).toEqual(keys);
  });

  test.each(keys)("%s: ko(params)가 ko 사전을 끼운 글과 같고 en의 값 이름도 같다", (key) => {
    const { params, ko } = NOTICE_SENTENCES[key];
    const sample = sampleParams(params);
    const koTemplate = lookupNotice("ko", key, source);
    expect(ko(sample)).toBe(fillNotice(koTemplate, sample));
    expect(varsOf(koTemplate)).toEqual([...params].sort());
    expect(varsOf(lookupNotice("en", key, source))).toEqual([...params].sort());
  });

  test("영어 사전에 한글이 없다", () => {
    for (const key of keys) expect(lookupNotice("en", key, source)).not.toMatch(/[가-힣]/);
  });

  test("서버 사본(생성 파일)이 원본 사전과 같다 — 다르면 yarn sync-notice-locales", () => {
    expect(NOTICE_LOCALES).toEqual(source);
    const generated = fs.readFileSync(path.join(process.cwd(), "src/data/noticeLocales.generated.js"), "utf8");
    expect(generated).toBe(
      "/** Generated by scripts/syncNoticeLocales.js — do not edit. */\n" +
        `export const NOTICE_LOCALES = ${JSON.stringify(source, null, 2)};\n`
    );
  });
});
