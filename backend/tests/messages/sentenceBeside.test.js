/**
 * 문자열은 그대로 두고 옆에 문장 종류를 싣는 자리(#2687).
 * Alter 도구·다른 코드가 그 문자열을 그대로 쓰므로 글자는 바꾸지 않고, 종류 표의 글과 같은지만 지킨다.
 */
import fs from "fs";
import path from "path";
import { SENTENCES, sentence, sentenceOf, withFamilyCode } from "../../src/messages/sentences.js";
import { skipReasonForCode } from "../../src/services/alterScheduleTime.js";
import { checkPublicHttpsUrl } from "../../src/utils/safeHttp.js";
import { EXCLUSIVE_FORM_MODES_CODE, validateExclusiveFormModes } from "../../src/services/altForms.js";
import { exportDocument } from "../../src/routes/documentExportHandler.js";
import { keyTestFailure } from "../../src/controllers/ai.js";
import { libraryExtractNotice } from "../../src/services/libraryExtractNotice.js";

const byCode = (code) => Object.values(SENTENCES).find((entry) => entry.code === code);

describe("문자열 옆에 싣는 문장 종류", () => {
  test("주소 확인(safeHttp): error는 전과 같은 글자고 code는 표의 그 문장이다", () => {
    const cases = [
      ["", "주소가 비었거나 너무 깁니다."],
      ["nope", "주소 형식이 올바르지 않습니다."],
      ["http://mcp.example.com/mcp", "https 주소만 쓸 수 있습니다."],
      ["https://user:pw@mcp.example.com", "주소에 계정 정보를 넣을 수 없습니다. 토큰 칸을 쓰세요."],
      ["https://127.0.0.1/mcp", "내부망 주소에는 연결할 수 없습니다."],
      ["https://db.internal/mcp", "내부망 주소에는 연결할 수 없습니다."],
    ];
    for (const [url, text] of cases) {
      const checked = checkPublicHttpsUrl(url);
      expect(checked.error).toBe(text);
      expect(byCode(checked.code).ko({})).toBe(text);
    }
    expect(checkPublicHttpsUrl("https://mcp.example.com/mcp").code).toBeUndefined();
  });

  test("퀴즈·평가 모드: 문자열은 그대로, 종류는 표에 있다", () => {
    const text = validateExclusiveFormModes({ quizMode: true, assessmentMode: true });
    expect(text).toBe("퀴즈 모드와 평가 모드는 동시에 사용할 수 없습니다.");
    expect(byCode(EXCLUSIVE_FORM_MODES_CODE).ko({})).toBe(text);
    expect(validateExclusiveFormModes({ quizMode: true })).toBeNull();
  });

  test("withFamilyCode: 묶음 코드는 code에, 문장 종류는 sentence에", () => {
    expect(withFamilyCode("INVALID_INPUT", "docExportEmpty")).toEqual({
      code: "INVALID_INPUT",
      sentence: "DOC_EXPORT_EMPTY",
      message: "내려받을 내용이 없어요.",
    });
  });

  test("sentenceOf: 표에 있는 종류만 옮긴다", () => {
    expect(sentenceOf({ sentence: "URL_HTTPS_ONLY" })).toEqual({ sentence: "URL_HTTPS_ONLY" });
    expect(sentenceOf({ sentence: "NOPE" })).toEqual({});
    expect(sentenceOf(null)).toEqual({});
  });

  test("Word 내려받기: message와 code는 전과 같고 sentence가 붙는다", () => {
    const call = (body) => {
      const res = { status(code) { this.statusCode = code; return this; }, send(payload) { this.payload = payload; return this; }, setHeader() {} };
      exportDocument({ body }, res);
      return res;
    };
    expect(call({ blocks: "# 글" })).toMatchObject({
      statusCode: 400,
      payload: { code: "INVALID_INPUT", sentence: "DOC_EXPORT_UNREADABLE", message: "내려받을 문서 내용을 읽지 못했어요." },
    });
    expect(call({ blocks: [] }).payload).toEqual({ code: "INVALID_INPUT", sentence: "DOC_EXPORT_EMPTY", message: "내려받을 내용이 없어요." });
    expect(sentence("exportFailed")).toEqual({ code: "EXPORT_FAILED", message: "파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요." });
  });

  test("키 테스트 진단 글은 전과 같은 글자고 종류(errorKind)가 함께 온다", () => {
    expect(keyTestFailure({ status: 401 })).toEqual({ valid: false, errorKind: "auth", error: "API 키가 유효하지 않거나 권한이 없습니다." });
    expect(keyTestFailure({ status: 404, apiMessage: "model not found" })).toEqual({
      valid: true,
      errorKind: "model",
      error: "선택한 모델을 이 키로 쓸 수 없습니다. 모델 목록에서 다른 모델을 골라 주세요.\nmodel not found",
    });
    expect(keyTestFailure({ status: 400 }).error).toBe("키는 확인됐지만 이 모델이 요청 형식을 거부했습니다. 관리자에게 알려 주세요.");
    expect(keyTestFailure({}).error).toBe("AI 제공자 응답 오류입니다. 잠시 후 다시 시도해 주세요.");
  });
});

describe("라이브러리 글 뽑기 알림", () => {
  const base = { extractedLength: 500, contentLength: 500, contentLimit: 200000, mimetype: "text/plain" };

  test("알릴 것이 없으면 빈 객체", () => {
    expect(libraryExtractNotice(base)).toEqual({});
  });

  test("extractWarning은 전과 같은 글자고 extractNotice에 종류가 실린다", () => {
    expect(libraryExtractNotice({ ...base, extractedLength: 0, contentLength: 0 })).toEqual({
      extractWarning: "텍스트를 추출하지 못했습니다. 스캔 PDF이거나 지원되지 않는 형식일 수 있습니다.",
      extractNotice: { message: "텍스트를 추출하지 못했습니다. 스캔 PDF이거나 지원되지 않는 형식일 수 있습니다.", code: "EXTRACT_EMPTY" },
    });
    expect(libraryExtractNotice({ ...base, extractedLength: 40, contentLength: 40, mimetype: "application/pdf" }).extractWarning).toBe(
      "추출된 텍스트가 매우 짧습니다. 스캔본이면 OCR이 필요할 수 있습니다."
    );
    expect(libraryExtractNotice({ ...base, extractedLength: 40, contentLength: 40 })).toEqual({});
    expect(libraryExtractNotice({ ...base, extractedLength: 300000, contentLength: 200000 })).toEqual({
      extractWarning: "본문이 저장 상한(200000자)을 넘어 앞부분만 저장했습니다.",
      extractNotice: { message: "본문이 저장 상한(200000자)을 넘어 앞부분만 저장했습니다.", code: "EXTRACT_TRUNCATED", params: { n: 200000 } },
    });
  });
});

describe("예약을 건너뛴 까닭(저장되는 고정 문장)", () => {
  const front = fs.readFileSync(path.join(__dirname, "../../../frontend/src/pages/settings/tab/routineSkipSummary.ts"), "utf8");
  const cases = [
    ["AI_NOT_ENABLED", "", "AI가 꺼져 있어 건너뛰었습니다."],
    ["AI_NOT_ENABLED_FOR_SEASON", "", "AI가 꺼져 있어 건너뛰었습니다."],
    ["AI_USAGE_LIMIT_EXCEEDED", "", "오늘 사용량을 초과해 건너뛰었습니다."],
    ["PERMISSION_DENIED", "", "선생님이 아니어서 건너뛰었습니다."],
    ["SCHEDULE_USER_MISSING", "", "사용자를 찾을 수 없어 건너뛰었습니다."],
    ["SCHEDULE_NOT_TEACHER", "", "선생님이 아니어서 건너뛰었습니다."],
    ["SEASON_NOT_FOUND", "", "학기를 찾을 수 없어 건너뛰었습니다."],
    ["", "", "실행 조건이 맞지 않아 건너뛰었습니다."],
  ];

  test.each(cases)("%s: 글자가 그대로고 프런트가 그 글자를 안다", (code, message, text) => {
    expect(skipReasonForCode(code, message)).toBe(text);
    expect(front).toContain(`"${text}"`);
  });
});
