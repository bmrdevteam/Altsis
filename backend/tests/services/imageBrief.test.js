import { resolveImageBrief } from "../../src/alter/tools/lib/imageBrief.js";
import { dispatchTurn, registerDispatchContext, registerDispatchExecutor, redeemDispatch, resetDispatchState } from "../../src/alter/skills/dispatch.js";

const academy = { imageGenEnabled: true, aiImage: { provider: "openai", apiKey: "k" } };
const reply = (brief) => async () => ({ text: `\`\`\`json\n${JSON.stringify(brief)}\n\`\`\``, usage: { promptTokens: 500, candidatesTokens: 200, totalTokens: 700 } });
const AUTUMN = { title: "가을 운동장", ratio: "auto", prompt: "단풍나무가 둘러싼 넓은 학교 운동장, 낮은 햇빛, 글자 없음." };
const none = { lastImage: async () => null };
const fieldsOf = (found) => Object.fromEntries(found.card.details[0].fields.map((one) => [one.label, one.value]));

describe("그림 카드의 설명 다듬기", () => {
  test("짧은 부탁을 자세한 설명으로 바꾸고 고른 그림체·비율·쓸 곳과 한 장 값을 보인다", async () => {
    const page = { imageStyle: "water", imageRatio: "tall", imageUse: "notice" };
    const found = await resolveImageBrief({ ctx: { academy, pageContext: page }, request: "가을 운동장" }, { ...none, complete: reply(AUTUMN) });
    expect(found.request).toBe(`${AUTUMN.prompt} 번짐이 살아 있는 맑은 수채화`);
    expect(fieldsOf(found)).toEqual({ "그림 설명": found.request, 그림체: "수채화", 비율: "세로", "쓸 곳": "안내문" });
    expect(found.card.text).toBe("이 그림을 그릴까요? 한 장에 약 80 Alt를 씁니다.");
    expect(found.ctx.pageContext.image).toEqual({ ratio: "tall", style: "water", use: "notice", title: "가을 운동장" });
    expect(found.usage.totalTokens).toBe(700);
  });

  test("비율을 고르지 않으면 부탁한 말, 쓸 곳, 정사각형 차례로 정한다", async () => {
    const ratio = async (pageContext, brief = AUTUMN) =>
      (await resolveImageBrief({ ctx: { academy, pageContext }, request: "가을 운동장" }, { ...none, complete: reply(brief) })).ctx.pageContext.image.ratio;
    expect(await ratio({})).toBe("square");
    expect(await ratio({ pageType: "deck" })).toBe("wide");
    expect(await ratio({ pageType: "deck", imageStyle: "auto", imageRatio: "auto", imageUse: "auto" })).toBe("wide");
    expect(await ratio({ pageType: "deck" }, { ...AUTUMN, ratio: "tall" })).toBe("tall");
    expect(await ratio({ imageRatio: "square", imageUse: "poster" })).toBe("square");
  });

  test("다듬지 못하면 사용자가 쓴 말로 그린다", async () => {
    for (const complete of [null, async () => null, async () => ({ text: "그릴 수 없습니다" }), async () => { throw new Error("down"); }, reply({ prompt: "학생의 얼굴을 크게" })]) {
      const found = await resolveImageBrief({ ctx: { academy, pageContext: {} }, request: "가을 운동장" }, { ...none, complete });
      expect(found.request).toBe("가을 운동장");
    }
  });

  test("실존하는 사람을 그려 달라면 모델을 부르지 않고 그 자리에서 거절한다", async () => {
    let called = 0;
    const found = await resolveImageBrief({ ctx: { academy }, request: "우리 반 학생 사진을 실사로" }, { ...none, complete: async () => { called += 1; } });
    expect(found).toEqual({ stop: "실존하는 학생이나 사람의 이미지는 만들지 않습니다.", told: true });
    expect(called).toBe(0);
  });

  test("그림 AI가 등록되지 않은 학교는 카드를 내지 않고 그 자리에서 알린다", async () => {
    for (const blank of [{ aiProvider: "anthropic", aiApiKey: "k" }, { aiImage: { provider: "openai", apiKey: "" } }]) {
      const found = await resolveImageBrief({ ctx: { academy: blank }, request: "가을 운동장" }, { ...none, complete: reply(AUTUMN) });
      expect(found).toMatchObject({ told: true, stop: expect.stringContaining("그림 AI를 등록") });
    }
  });

  test("「위 내용을 그려 줘」는 바로 앞 답을 함께 보고, 연락처는 가린다", async () => {
    let seen = "";
    const complete = async (req) => { seen = req.messages[0].content; return reply(AUTUMN)(); };
    await resolveImageBrief({ ctx: { academy, priorAnswer: "겨울 방학 안내. 문의 010-1234-5678" }, request: "위 내용을 이미지로 그려 줘" }, { ...none, complete });
    expect(seen).toContain("겨울 방학 안내");
    expect(seen).not.toContain("010-1234-5678");
  });

  test("「다시 그리기」는 같은 설명과 비율로, 고쳐 달라는 말은 앞 설명을 보고 다시 쓴다", async () => {
    const before = { prompt: AUTUMN.prompt, ratio: "wide", style: "illust", use: "deck", title: "가을 운동장" };
    const seen = [];
    const complete = async (req) => {
      seen.push(req.messages[0].content);
      return reply({ ...AUTUMN, prompt: "더 밝은 운동장" })();
    };
    const deps = { lastImage: async () => before, complete };
    const again = await resolveImageBrief({ ctx: { academy, pageContext: { imageAgain: true } }, request: "다시 그려 줘" }, deps);
    expect(again.request).toBe(before.prompt);
    expect(again.ctx.pageContext.image).toEqual({ ratio: "wide", style: "illust", use: "deck", title: "가을 운동장" });
    expect(seen).toHaveLength(0);
    const brighter = await resolveImageBrief({ ctx: { academy, pageContext: {} }, request: "더 밝게" }, deps);
    expect(seen[0]).toContain(before.prompt);
    expect(brighter.request).toBe("더 밝은 운동장");
  });

  test("고쳐 달라는 말은 지금 말, 설정 카드, 앞 그림 차례로 따르고 새 그림은 앞 그림을 잇지 않는다", async () => {
    const before = { prompt: AUTUMN.prompt, ratio: "wide", style: "illust", use: "auto", title: "가을 운동장" };
    const image = async (brief, page = {}) =>
      (await resolveImageBrief({ ctx: { academy, pageContext: page }, request: "고쳐 줘" }, { lastImage: async () => before, complete: reply({ ...AUTUMN, ...brief }) })).ctx.pageContext.image;
    expect(await image({ revises: true })).toMatchObject({ ratio: "wide", style: "illust" });
    expect(await image({ revises: true, ratio: "tall", style: "water" }, { imageRatio: "wide", imageStyle: "photo" })).toMatchObject({ ratio: "tall", style: "water" });
    expect(await image({ revises: false })).toMatchObject({ ratio: "square", style: "auto" });
    expect(await image({ revises: false, ratio: "tall" }, { imageRatio: "wide" })).toMatchObject({ ratio: "wide" });
  });
});

describe("그림 카드", () => {
  afterEach(() => resetDispatchState());

  test("카드에 설명과 값을 보이고, 누르면 그 설명과 비율이 그리는 곳까지 간다", async () => {
    const ran = [];
    registerDispatchContext("generate_image", (args) => resolveImageBrief(args, { ...none, complete: reply(AUTUMN) }));
    registerDispatchExecutor("generate_image", async ({ message, context }) => {
      ran.push({ message, image: context.image });
      return { text: "이미지를 만들었습니다.", draft: null, images: [] };
    });
    const user = { _id: "teacher-1", auth: "member" };
    const turn = await dispatchTurn({
      skillId: "generate_image", request: "가을 운동장", academyId: "eval",
      skillGate: { actor: { role: "teacher", staff: false, student: false, auth: "member" }, flags: { imageGenEnabled: true }, chip: null },
      ctx: { user, academyId: "eval", academy, pageContext: { imageRatio: "wide" } },
    });
    expect(turn.text).toContain("80 Alt");
    expect(turn.usage.totalTokens).toBe(700);
    expect(turn.confirmation.details[0].fields[0]).toMatchObject({ label: "그림 설명", value: AUTUMN.prompt, long: true });
    expect(ran).toHaveLength(0);
    await redeemDispatch({ academyId: "eval", actorId: user._id, user, confirmationId: turn.confirmation.id, action: "proceed" });
    expect(ran).toEqual([{ message: AUTUMN.prompt, image: expect.objectContaining({ ratio: "wide", title: "가을 운동장" }) }]);
  });
});
