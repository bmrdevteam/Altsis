/** 그림 찾기(Pixabay): 조건(24시간 보관·안전 검색), 받는 곳과 파일 확인, 쪽마다 고르기. 밖으로 요청하지 않는다. */
import { loadPicture, picturesEnabled, searchPictures } from "../../src/services/pictures/pixabay.js";
import { pickPictures, withoutNames } from "../../src/services/pictures/pick.js";

const KEY = process.env.PIXABAY_API_KEY;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const hit = (id, over = {}) => ({
  id, pageURL: `https://pixabay.com/photos/${id}/`, webformatURL: `https://pixabay.com/get/${id}_640.jpg`, largeImageURL: `https://pixabay.com/get/${id}_1280.jpg`,
  imageWidth: 4000, imageHeight: 2000, user: "kim", tags: "새싹", ...over,
});
const memory = () => {
  const kept = new Map();
  return { kept, get: async (key) => kept.get(key) ?? null, set: async (key, value, seconds) => void kept.set(key, value) || seconds };
};
const answers = (body, status = 200) => jest.fn(async () => new Response(typeof body === "object" && !Buffer.isBuffer(body) ? JSON.stringify(body) : body, { status }));

beforeEach(() => { process.env.PIXABAY_API_KEY = "test-key"; });
afterAll(() => { if (KEY === undefined) delete process.env.PIXABAY_API_KEY; else process.env.PIXABAY_API_KEY = KEY; });

test("키가 없으면 꺼져 있다", async () => {
  delete process.env.PIXABAY_API_KEY;
  expect(picturesEnabled()).toBe(false);
  await expect(searchPictures("새싹", {}, { fetchImpl: answers({}), store: memory() })).rejects.toMatchObject({ code: "PICTURES_OFF" });
});

test("안전 검색으로 묻고, 같은 찾기는 다시 묻지 않는다", async () => {
  const [fetchImpl, store] = [answers({ hits: [hit(1), hit(2, { largeImageURL: "https://evil.example/a.jpg" })] }), memory()];
  const found = await searchPictures("새싹 흙", { orientation: "vertical" }, { fetchImpl, store });
  expect(found).toEqual([expect.objectContaining({ id: "1", width: 1280, height: 640, user: "kim" })]);
  await searchPictures("새싹  흙", { orientation: "vertical" }, { fetchImpl, store });
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  const asked = new URL(fetchImpl.mock.calls[0][0]);
  expect(Object.fromEntries(asked.searchParams)).toMatchObject({ safesearch: "true", lang: "ko", orientation: "vertical", q: "새싹 흙" });
});

test("안전 검색을 지난 노출 있는 사진도 뺀다", async () => {
  const revealing = hit(1, { tags: `${"나뭇잎, ".repeat(30)}레이스 란제리, 관능적인` });
  const found = await searchPictures("햇빛 나뭇잎", {}, { fetchImpl: answers({ hits: [revealing, hit(2, { tags: "숲, human, 나뭇잎" }), hit(3, { tags: "여성, 숲" })] }), store: memory() });
  expect(found.map(({ id, people }) => [id, people])).toEqual([["2", false], ["3", true]]);
});

test("오류에 키가 실리지 않고, 많이 물었다는 답은 따로 알린다", async () => {
  const broken = jest.fn(async (url) => { throw new Error(`fetch failed ${url}`); });
  const err = await searchPictures("새싹", {}, { fetchImpl: broken, store: memory() }).catch((error) => error);
  expect(err.code).toBe("PICTURES_UNAVAILABLE");
  expect(JSON.stringify([err.message, String(err.cause)])).not.toContain("test-key");
  await expect(searchPictures("새싹", {}, { fetchImpl: answers("", 429), store: memory() })).rejects.toMatchObject({ code: "PICTURES_BUSY" });
});

test("그림은 내용이 PNG·JPEG일 때만 받는다", async () => {
  const from = (bytes) => jest.fn(async (url) => new Response(String(url).includes("/api/") ? JSON.stringify({ hits: [hit(7)] }) : bytes));
  await expect(loadPicture("7", { fetchImpl: from(JPEG), store: memory() })).resolves.toMatchObject({ mime: "image/jpeg", width: 1280, height: 640 });
  await expect(loadPicture("7", { fetchImpl: from("<svg/>"), store: memory() })).rejects.toMatchObject({ code: "PICTURES_UNAVAILABLE" });
  await expect(loadPicture("../7", { fetchImpl: from(JPEG), store: memory() })).rejects.toMatchObject({ code: "PICTURE_NOT_FOUND" });
});

describe("쪽마다 고르기", () => {
  test("이름은 찾을 낱말에서 빼고, 같은 그림을 두 번 쓰지 않는다", async () => {
    const [one, two] = [{ id: "1", tags: "새싹, 잎" }, { id: "2", tags: "잎" }];
    const search = jest.fn(async () => [one, two]);
    const picked = await pickPictures([{ find: "김하늘 새싹" }, {}, { find: "잎" }], { orientation: "vertical", names: new Set(["김하늘"]) }, search);
    expect(picked).toEqual([one, null, two]);
    expect(search.mock.calls.map(([words]) => words)).toEqual(["새싹", "잎"]);
    expect(withoutNames("김하늘", new Set(["김하늘"]))).toBe("");
  });

  test("찾은 낱말이 꼬리표에 없는 그림은 쓰지 않고, 같으면 맨 앞 낱말이 있는 것을 쓴다", async () => {
    const [window, sea, leaf] = [{ id: "1", tags: "조직, 배경, 창문, 교회" }, { id: "2", tags: "햇빛, 바다" }, { id: "3", tags: "나뭇잎, 숲" }];
    expect(await pickPictures([{ find: "나뭇잎 햇빛" }], {}, async () => [window, sea, leaf])).toEqual([leaf]);
    expect(await pickPictures([{ find: "나뭇잎 햇빛" }], {}, async () => [window])).toEqual([null]);
  });

  test("꼬리표 끝에만 낱말이 있는 그림은 쓰지 않는다: 그림 쪽 주소에 적힌 주제를 본다", async () => {
    const at = (id, slug, tags) => ({ id, tags, page: `https://pixabay.com/ko/photos/${encodeURIComponent(slug)}-${id}/` });
    const bowl = at("5504869", "개-애완-동물-음식-그릇", "개, 애완 동물, 음식, 그릇, 급식");
    const sign = at("5655110", "로그인-게시물-화살표-기호", "로그인, 게시물, 화살표, 기호, 나무, 숲");
    const fern = at("10014894", "양치식물-녹색-잎-자연", "양치식물, 녹색, 잎, 자연");
    expect(await pickPictures([{ find: "급식 식판" }, { find: "숲 나무" }, { find: "초록 잎" }], {}, async () => [bowl, sign, fern])).toEqual([null, null, fern]);
  });

  test("사람이 나온 사진은 사람을 찾은 때만 쓰고, 찾은 낱말이 많은 것을 먼저 쓴다", async () => {
    const hits = [{ id: "1", tags: "여성, 햇빛, 잎", people: true }, { id: "2", tags: "햇빛, 바다" }, { id: "3", tags: "햇빛, 잎" }];
    expect(await pickPictures([{ find: "햇빛 잎" }], {}, async () => hits)).toEqual([hits[2]]);
    const farmer = [{ id: "4", tags: "남자, 농부, 밭", people: true }];
    expect(await pickPictures([{ find: "농부 밭" }], {}, async () => farmer)).toEqual(farmer);
    expect(await pickPictures([{ find: "새싹" }], {}, async () => farmer)).toEqual([null]);
  });

  test("찾지 못하거나 막히면 그림 없이 간다", async () => {
    expect(await pickPictures([{ find: "없음" }], {}, async () => [])).toEqual([null]);
    const busy = async () => { throw Object.assign(new Error("busy"), { code: "PICTURES_BUSY" }); };
    expect(await pickPictures([{ find: "가" }, { find: "나" }], {}, busy)).toEqual([null, null]);
  });
});
