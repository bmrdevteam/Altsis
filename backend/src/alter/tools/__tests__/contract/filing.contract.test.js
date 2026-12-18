/**
 * 계약 시험: 내 양식 찾기 도구가 서버가 응답 저장을 막는 판정과 같게 본다(계획 7묶음, 메모리 DB).
 * - find_my_form(양식 이름을 그대로 찾을 말로) ↔ 응답 저장(POST /alt-sheet-rows/draft, controllers/altSheetRows.js saveDraft).
 *   화면 쪽은 없는 응답 id를 실어 보낸다. 판정(canRespondForm)을 지나면 그 id를 찾다가 404 ROW_NOT_FOUND로 멈추므로
 *   아무것도 쓰지 않고 「낼 수 있음」을 안다. 판정에 막히면 403과 막은 까닭이 온다.
 * 상태는 세 가지다: 낼 수 있음(open), 보이지만 지금은 못 냄(closed:까닭), 내 양식이 아님(none).
 * 도구는 찾은 양식의 closed 까닭을, 화면은 403 까닭을 쓰고, 멤버가 아니거나 양식·보드가 없으면 none이다.
 * 지금 다른 곳은 knownGaps.js에 「이름|화면 상태→도구 상태」로 적힌 것만 허용한다.
 * 학교 자료 찾기(search_school_data)는 모델이 쓴 조회문을 돌리는 도구라 같은 입력에 같은 결과를 기대할 수 없어 여기서 다루지 않는다.
 */
import mongoose from "mongoose";
import { router as sheetRowRoutes } from "../../../../routes/altSheetRows.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, toolCtx } from "./fixtureSchool.js";
import { FORMS } from "./fixtureBoards.js";
import { ALL_FORM_TITLES, FILING_FORMS, seedContractFiling } from "./fixtureFiling.js";
import { KNOWN_GAPS, gapsFor } from "./knownGaps.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(courses.contract.test.js와 같음).
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const formTool = contractTool("find_my_form");

// 도구는 교사로 등록된 사람만 쓴다(permission roles teacher). 고정 자료에서 학생 말고 모두 교사로 등록되어 있다.
const PERSONAS = ["teacher", "otherTeacher", "schoolManager", "academyAdmin"];
const NOT_MEMBER = "이 양식의 멤버가 아닙니다.";

let forms = {};

const sorted = (values) => [...(values || [])].sort();
/** knownGaps의 「이름|화면 상태→도구 상태」를 { 이름: [화면, 도구] }로. */
const pairGaps = (person) =>
  Object.fromEntries(
    gapsFor("find_my_form", person, "pair").map((item) => {
      const [title, states] = item.split("|");
      return [title, states.split("→")];
    })
  );
/** 기대값: 화면 상태에서, 적힌 차이와 화면 상태가 꼭 맞는 양식만 도구 상태로 바꾼다. */
const expected = (screenKeys, person) => {
  const pairs = pairGaps(person);
  return sorted(
    screenKeys.map((key) => {
      const [title, state] = [key.slice(0, key.indexOf("|")), key.slice(key.indexOf("|") + 1)];
      const pair = pairs[title];
      return pair && pair[0] === state ? `${title}|${pair[1]}` : key;
    })
  );
};

const screenState = async (person, title) => {
  const res = await callScreen(sheetRowRoutes, {
    method: "post",
    path: "/draft",
    user: PEOPLE[person],
    academyId: EVAL_ACADEMY,
    body: { form: String(forms[title]._id), data: {}, row: String(new mongoose.Types.ObjectId()) },
  });
  const message = res.body?.message;
  if (res.status === 404 && message === "ROW_NOT_FOUND") return "open";
  if (res.status === 404) return "none";
  if (res.status === 403) return message === NOT_MEMBER ? "none" : `closed:${message}`;
  throw new Error(`화면 ${res.status}: ${JSON.stringify(res.body)}`);
};

const toolState = async (person, title) => {
  const out = await formTool.execute(toolCtx(person), { query: title });
  const hit = (out.forms || []).find((form) => form.form === title);
  if (!hit) return "none";
  return hit.closed ? `closed:${hit.closed}` : "open";
};

const keysFor = async (person, read) => {
  const keys = [];
  for (const title of ALL_FORM_TITLES) keys.push(`${title}|${await read(person, title)}`);
  return sorted(keys);
};

beforeAll(async () => {
  await startEvalMongo();
  ({ forms } = await seedContractFiling());
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("고정 시험 자료", () => {
  it("비교하는 양식이 모두 있다", () => {
    expect(sorted(Object.keys(forms))).toEqual(sorted(ALL_FORM_TITLES));
  });

  it("비공개 초안과 다른 학교 양식은 누구도 도구로 찾지 못한다", async () => {
    for (const person of PERSONAS) {
      expect(await toolState(person, FORMS.draft)).toBe("none");
      expect(await toolState(person, FORMS.other)).toBe("none");
    }
  });

  it("지운 보드에 남은 양식은 화면 API도 도구도 누구에게나 받지 않는다(services/liveFormBoard.js)", async () => {
    for (const person of PERSONAS) {
      expect([person, await screenState(person, FORMS.gone)]).toEqual([person, "none"]);
      expect([person, await toolState(person, FORMS.gone)]).toEqual([person, "none"]);
    }
  });

  it("마감된 양식과 아직 열리지 않은 양식은 교사팀 보드 작성자에게 까닭과 함께 막힌다", async () => {
    expect(await screenState("teacher", FILING_FORMS.closed)).toBe("closed:양식이 마감되었습니다.");
    expect(await screenState("teacher", FILING_FORMS.notYet)).toBe("closed:양식이 아직 공개되지 않았습니다.");
  });
});

describe("find_my_form ↔ 응답 저장 판정", () => {
  it.each(PERSONAS)("%s: 양식마다 낼 수 있는지가 같다", async (person) => {
    const screen = await keysFor(person, screenState);
    const tool = await keysFor(person, toolState);
    expect(tool).toEqual(expected(screen, person));
  });

  it("knownGaps에 적힌 차이는 아직 실제로 있다(고쳐졌으면 목록에서 지운다)", async () => {
    for (const gap of KNOWN_GAPS.filter((item) => item.tool === "find_my_form")) {
      expect(gap.side).toBe("pair");
      const people = gap.persona === "*" ? PERSONAS : [gap.persona];
      const [title, states] = gap.item.split("|");
      for (const person of people) {
        const actual = `${await screenState(person, title)}→${await toolState(person, title)}`;
        expect({ person, title, states: actual }).toEqual({ person, title, states });
      }
    }
  });
});
