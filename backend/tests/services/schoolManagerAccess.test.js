/**
 * 학교 관리자는 계정 등급(auth)이 아니라 소속 줄(schoolAuth)로 정한다(utils/schoolManager.js).
 * 등급만 보던 컨트롤러와 서비스가 같은 규칙을 쓰는지 역할마다 본다. 자료는 지어낸 것이다.
 */
import httpMocks from "node-mocks-http";
import mongoose from "mongoose";

jest.mock("../../src/models/index.js", () =>
  require("../helpers/fakeModels.js").mockModelsModule([
    "AltForm", "AltSheetRow", "Board", "BoardFavorite", "Enrollment", "Form", "Registration", "School", "Season", "Syllabus",
  ])
);
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/boardChat.js", () => ({ syncBoardChatParticipants: async () => {}, deactivateBoardChatRoom: async () => {} }));
jest.mock("../../src/services/syllabusDelete.js", () => ({ deleteSyllabus: async () => {} }));

import * as boards from "../../src/controllers/boards.js";
import * as forms from "../../src/controllers/forms.js";
import * as syllabuses from "../../src/controllers/syllabuses.js";
import { updateAssessment } from "../../src/controllers/altSheetRows.js";
import { assertGoogleStaff } from "../../src/services/alterGoogleOAuth.js";
import { assertMemoryAuthor } from "../../src/services/alterMemories.js";
import { fakeModels } from "../helpers/fakeModels.js";

const oid = () => new mongoose.Types.ObjectId();
const HOME = oid();
const AWAY = oid();
const at = (school, schoolAuth) => ({ school, ...(schoolAuth ? { schoolAuth } : {}) });
const person = (auth, ...schools) => ({ _id: oid(), academyId: "test", userId: "sample", userName: "시험", auth, schools });

const PEOPLE = {
  "아카데미 관리자": person("admin"),
  "소속 줄이 관리자인 멤버": person("member", at(HOME, "manager")),
  "예전 매니저(소속 줄에 표시 없음)": person("manager", at(HOME)),
  "다른 학교의 학교 관리자": person("manager", at(AWAY, "manager"), at(HOME, "member")),
  "모든 소속이 구성원인 매니저": person("manager", at(HOME, "member")),
  "구성원": person("member", at(HOME, "member")),
};
const MANAGERS = Object.keys(PEOPLE).slice(0, 3);
const OTHERS = Object.keys(PEOPLE).slice(3);

const call = async (handler, who, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user: PEOPLE[who], params: {}, query: {}, body: {}, ...req }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};

beforeEach(() => fakeModels.reset());

describe("학교 안의 일은 그 학교 관리자만", () => {
  describe("보드 관리 목록", () => {
    const list = (who) => {
      fakeModels.put("School", { _id: HOME });
      const board = { _id: oid(), school: HOME, creator: oid() };
      fakeModels.put("Board", { ...board, toObject: () => ({ ...board }) });
      return call(boards.find, who, { query: { school: String(HOME), mode: "manage" } });
    };
    test.each(MANAGERS)("%s: 연다", async (who) => {
      const { status, body } = await list(who);
      expect([status, body.boards?.length]).toEqual([200, 1]);
    });
    test.each(OTHERS)("%s: 403", async (who) => expect((await list(who)).status).toBe(403));
  });

  describe("응답 채점", () => {
    const grade = (who) => {
      fakeModels.put("AltForm", { _id: "form1", isActive: true, creator: oid(), settings: { assessmentMode: true }, fields: [] });
      fakeModels.put("Board", { _id: "board1", school: HOME, schoolId: "home", creator: oid() });
      fakeModels.put("AltSheetRow", { _id: "row1", isActive: true, form: "form1", board: "board1", data: new Map(), markModified() {}, save: async () => {} });
      return call(updateAssessment, who, { params: { _id: "row1" }, body: { byField: {} } });
    };
    test.each(MANAGERS)("%s: 저장한다", async (who) => expect((await grade(who)).status).toBe(200));
    test.each(OTHERS)("%s: 403", async (who) => expect((await grade(who)).status).toBe(403));
  });

  describe("강의계획서", () => {
    const teacher = { user: oid(), userId: "t", userName: "교사" };
    const body = { classTitle: "수업", time: [], point: 1, classroom: "", subject: ["국어"], info: {}, limit: 0, teachers: [{ ...teacher, _id: String(teacher.user) }] };
    const course = (extra = {}) => {
      fakeModels.put("Registration", { ...teacher, permissionSyllabusV2: true, formEvaluation: [] });
      return fakeModels.put("Syllabus", { _id: "syl1", school: HOME, user: oid(), count: 0, ...body, teachers: [], save: jest.fn(async () => {}), toObject() { return { ...this }; }, ...extra });
    };
    const changeSubject = (who) => call(syllabuses.updateSubject, who, { params: { _id: "syl1" }, body: { subject: ["영어"] } });

    test.each(MANAGERS)("%s: 교과목까지 바꾼다", async (who) => {
      const syllabus = course({ count: 1 });
      expect((await call(syllabuses.updateV2, who, { params: { _id: "syl1" }, body })).status).toBe(200);
      expect((await changeSubject(who)).status).toBe(200);
      expect(syllabus.subject).toEqual(["영어"]);
    });
    test.each(OTHERS)("%s: 고치지 못한다", async (who) => {
      const syllabus = course();
      expect((await call(syllabuses.updateV2, who, { params: { _id: "syl1" }, body })).status).toBe(403);
      expect((await changeSubject(who)).status).toBe(403);
      expect(syllabus.save).not.toHaveBeenCalled();
    });

    // 만든 사람은 승인이 끝난 계획서를 고치거나 수강생이 있는 수업을 지울 수 없다. 그 학교 관리자는 만든 사람이어도 된다.
    const confirmed = (who) => course({ user: PEOPLE[who]._id, teachers: [{ _id: oid(), confirmed: true }] });
    const enrolled = (who) => course({ user: PEOPLE[who]._id, count: 1 });
    test("만든 사람이 그 학교 관리자면 관리자 규칙을 따른다", async () => {
      const who = "소속 줄이 관리자인 멤버";
      confirmed(who);
      expect((await call(syllabuses.updateV2, who, { params: { _id: "syl1" }, body })).status).toBe(200);
    });
    test("만든 사람이 다른 학교 관리자면 만든 사람 규칙을 따른다", async () => {
      const who = "다른 학교의 학교 관리자";
      confirmed(who);
      expect((await call(syllabuses.updateV2, who, { params: { _id: "syl1" }, body })).status).toBe(403);
      fakeModels.reset();
      enrolled(who);
      expect(await call(syllabuses.remove, who, { params: { _id: "syl1" } })).toMatchObject({ status: 403, body: { message: "SYLLABUS_ENROLLED_ALREADY" } });
    });
  });
});

describe("아카데미에 하나인 것은 어느 학교든 학교 관리자면", () => {
  const ANY = [...MANAGERS, "다른 학교의 학교 관리자"];
  const NONE = ["모든 소속이 구성원인 매니저", "구성원"];
  const view = async (who) => {
    fakeModels.reset();
    fakeModels.put("Form", { _id: "form1", permissionView: { teacher: true, student: false, exceptions: [] } });
    const list = await call(forms.find, who);
    return { one: (await call(forms.find, who, { params: { _id: "form1" } })).status, list: list.body.forms.length };
  };

  test.each(ANY)("%s: 양식을 보고 구글 연결과 기억을 쓴다", async (who) => {
    expect(await view(who)).toEqual({ one: 200, list: 1 });
    await expect(assertMemoryAuthor({ academyId: "test", user: PEOPLE[who] })).resolves.toBeUndefined();
    await expect(assertGoogleStaff("test", PEOPLE[who])).resolves.toBeUndefined();
  });
  test.each(NONE)("%s: 양식은 열람 권한을 따른다", async (who) => {
    expect(await view(who)).toEqual({ one: 403, list: 0 });
  });
});
