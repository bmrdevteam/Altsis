/**
 * 설문 파일 링크: 키만으로 발급하지 않고, 그 파일을 담은 응답·질문을 볼 수 있는 사람에게만 발급한다.
 * 응답을 저장할 때는 이 아카데미 설문 경로의 파일 키만 받는다.
 */
var mockState = {};

function mockMatches(doc, query = {}) {
  return Object.entries(query).every(([key, value]) => {
    if (key === "answers.files.key") {
      return (doc.answers || []).some((a) => (a.files || []).some((f) => f.key === value));
    }
    if (key === "surveys.questions.attachments.key") {
      return (doc.surveys || []).some((s) =>
        (s.questions || []).some((q) => (q.attachments || []).some((f) => f.key === value))
      );
    }
    return String(doc[key]) === String(value);
  });
}

function mockModel(name) {
  return () => {
    const rows = () => mockState[name] || [];
    const lazy = (value) => ({
      lean: async () => value,
      then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
    });
    return {
      findOne: (query) => lazy(rows().find((doc) => mockMatches(doc, query)) || null),
      findById: (id) => lazy(rows().find((doc) => String(doc._id) === String(id)) || null),
    };
  };
}

jest.mock("../../src/models/index.js", () => ({
  Board: mockModel("Board"),
  Post: mockModel("Post"),
  SurveyResponse: mockModel("SurveyResponse"),
}));
jest.mock("../../src/utils/schoolManager.js", () => ({
  isSchoolManager: (user) => user.manager === true,
}));
// 보드 열람(학기·구성원)은 services/boardAccess.js가 정한다. 여기서는 members 목록으로 흉내 낸다.
jest.mock("../../src/services/boardAccess.js", () => ({
  boardAccess: async (academyId, board, user) => {
    const canRead = (board.members || []).includes(String(user._id));
    return { role: null, canRead, canWrite: false };
  },
}));
jest.mock("../../src/services/boards.js", () => ({
  canUserSeePost: (post, user) => !post.isDraft || String(post.author) === String(user._id),
}));

import {
  canSignSurveyFile,
  canViewSurveyResults,
  foreignAnswerFileKey,
  isSurveyFileKey,
} from "../../src/services/surveyFileAccess.js";

const ACADEMY = "acad";
const author = { _id: "author", academyId: ACADEMY };
const respondent = { _id: "resp", academyId: ACADEMY };
const classmate = { _id: "mate", academyId: ACADEMY };
const outsider = { _id: "out", academyId: ACADEMY };
const manager = { _id: "mgr", academyId: ACADEMY, manager: true };
const otherAcademy = { _id: "resp", academyId: "other" };

const ANSWER_KEY = `${ACADEMY}/survey/post1/1_answer.pdf`;
const QUESTION_KEY = `${ACADEMY}/survey/temp/1_question.png`;

function seed({ showResults = "creator", isDraft = false } = {}) {
  mockState = {
    Board: [{ _id: "board1", school: "school1", members: ["author", "resp", "mate"] }],
    Post: [
      {
        _id: "post1",
        board: "board1",
        author: "author",
        isActive: true,
        isDraft,
        surveys: [
          {
            _id: "survey1",
            settings: { showResults },
            questions: [{ id: "q1", attachments: [{ key: QUESTION_KEY }] }],
          },
        ],
      },
    ],
    SurveyResponse: [
      {
        _id: "r1",
        post: "post1",
        surveyId: "survey1",
        respondent: "resp",
        answers: [{ questionId: "q2", files: [{ key: ANSWER_KEY }] }],
      },
    ],
  };
}

describe("isSurveyFileKey", () => {
  it("이 아카데미의 설문 경로만 받는다", () => {
    expect(isSurveyFileKey(ACADEMY, ANSWER_KEY)).toBe(true);
    expect(isSurveyFileKey(ACADEMY, "other/survey/post1/a.pdf")).toBe(false);
    expect(isSurveyFileKey(ACADEMY, `${ACADEMY}/posts/post1/a.pdf`)).toBe(false);
    expect(isSurveyFileKey(ACADEMY, `${ACADEMY}/survey/../archive/a.pdf`)).toBe(false);
    expect(isSurveyFileKey(ACADEMY, `${ACADEMY}/survey`)).toBe(false);
    expect(isSurveyFileKey(ACADEMY, [ANSWER_KEY])).toBe(false);
    expect(isSurveyFileKey("", ANSWER_KEY)).toBe(false);
  });
});

describe("foreignAnswerFileKey", () => {
  it("모든 파일 키가 이 아카데미 설문 경로면 null", () => {
    expect(foreignAnswerFileKey(ACADEMY, [{ value: "글" }, { files: [{ key: ANSWER_KEY }] }])).toBeNull();
    expect(foreignAnswerFileKey(ACADEMY, "not-array")).toBeNull();
  });

  it("다른 경로의 키나 배열이 아닌 files는 돌려준다", () => {
    expect(foreignAnswerFileKey(ACADEMY, [{ files: [{ key: "other/survey/p/a.pdf" }] }])).toBe(
      "other/survey/p/a.pdf"
    );
    expect(foreignAnswerFileKey(ACADEMY, [{ files: [{ key: { $ne: "" } }] }])).not.toBeNull();
    expect(foreignAnswerFileKey(ACADEMY, [{ files: "x" }])).toBe("x");
  });
});

describe("canSignSurveyFile: 응답 파일", () => {
  beforeEach(() => seed());

  it("응답한 본인은 받는다", async () => {
    await expect(canSignSurveyFile(respondent, ANSWER_KEY)).resolves.toBe(true);
  });

  it("설문 작성자와 학교 관리자는 받는다", async () => {
    await expect(canSignSurveyFile(author, ANSWER_KEY)).resolves.toBe(true);
    await expect(canSignSurveyFile(manager, ANSWER_KEY)).resolves.toBe(true);
  });

  it("결과를 볼 수 없는 같은 보드 구성원은 못 받는다", async () => {
    await expect(canSignSurveyFile(classmate, ANSWER_KEY)).resolves.toBe(false);
  });

  it("afterResponse 설문은 응답한 구성원만 다른 응답 파일을 받는다", async () => {
    seed({ showResults: "afterResponse" });
    await expect(canSignSurveyFile(classmate, ANSWER_KEY)).resolves.toBe(false);
    mockState.SurveyResponse.push({ _id: "r2", post: "post1", surveyId: "survey1", respondent: "mate", answers: [] });
    await expect(canSignSurveyFile(classmate, ANSWER_KEY)).resolves.toBe(true);
  });

  it("다른 아카데미 사용자는 같은 키라도 못 받는다", async () => {
    await expect(canSignSurveyFile(otherAcademy, ANSWER_KEY)).resolves.toBe(false);
  });

  it("어느 기록에도 없는 키는 못 받는다", async () => {
    await expect(canSignSurveyFile(author, `${ACADEMY}/survey/post1/unknown.pdf`)).resolves.toBe(false);
  });

  it("게시글이 지워지면 작성자 외에는 응답 파일을 못 받는다", async () => {
    mockState.Post[0].isActive = false;
    await expect(canSignSurveyFile(manager, ANSWER_KEY)).resolves.toBe(false);
    await expect(canSignSurveyFile(respondent, ANSWER_KEY)).resolves.toBe(true);
  });
});

describe("canSignSurveyFile: 질문 첨부", () => {
  beforeEach(() => seed());

  it("게시글을 볼 수 있는 보드 구성원은 받는다", async () => {
    await expect(canSignSurveyFile(classmate, QUESTION_KEY)).resolves.toBe(true);
  });

  it("보드 구성원이 아니면 못 받는다", async () => {
    await expect(canSignSurveyFile(outsider, QUESTION_KEY)).resolves.toBe(false);
  });

  it("비공개(초안) 게시글은 작성자만 받는다", async () => {
    seed({ isDraft: true });
    await expect(canSignSurveyFile(classmate, QUESTION_KEY)).resolves.toBe(false);
    await expect(canSignSurveyFile(author, QUESTION_KEY)).resolves.toBe(true);
  });
});

describe("지운 보드의 설문", () => {
  beforeEach(() => {
    seed();
    mockState.Board[0].isActive = false;
  });

  it("응답 파일은 응답한 본인 말고는 못 받고, 질문 첨부는 구성원도 못 받는다", async () => {
    await expect(canSignSurveyFile(respondent, ANSWER_KEY)).resolves.toBe(true);
    await expect(canSignSurveyFile(manager, ANSWER_KEY)).resolves.toBe(false);
    await expect(canSignSurveyFile(author, ANSWER_KEY)).resolves.toBe(false);
    await expect(canSignSurveyFile(classmate, QUESTION_KEY)).resolves.toBe(false);
  });

  it("작성자·관리자라도 결과를 볼 수 없다", async () => {
    const post = mockState.Post[0];
    await expect(canViewSurveyResults(author, post, post.surveys[0])).resolves.toBe(false);
    await expect(canViewSurveyResults(manager, post, post.surveys[0])).resolves.toBe(false);
  });
});

describe("canViewSurveyResults", () => {
  beforeEach(() => seed());

  it("creator 설문은 작성자·관리자만", async () => {
    const post = mockState.Post[0];
    const survey = post.surveys[0];
    await expect(canViewSurveyResults(author, post, survey)).resolves.toBe(true);
    await expect(canViewSurveyResults(manager, post, survey)).resolves.toBe(true);
    await expect(canViewSurveyResults(respondent, post, survey)).resolves.toBe(false);
  });
});
