/** 임시: 진짜 크롬의 가짜 마이크와 카메라로 발표 녹화를 눌러 본다. 확인한 뒤 지운다. */
import { expect, HOME, TEACHER, test } from "./screen.js";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } });
test.setTimeout(90_000);

const say = (name, value) => console.log(`[녹화] ${name} ${JSON.stringify(value)}`);
const picture = async (page, name) => {
  const shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" });
  console.log(`[그림] ${name} ${shot.toString("base64")}`);
};
const openDeck = async (openAs, size) => {
  const page = await openAs(TEACHER);
  await page.addInitScript(() => {
    localStorage.setItem("appDesignStyle", "modern");
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      if (blob.type?.startsWith("video/")) window.madeVideo = blob;
      return make(blob);
    };
  });
  if (size) await page.setViewportSize(size);
  // 시험 학원은 드라이브가 꺼져 있고 S3도 없다. 드라이브의 답만 지어낸다.
  const item = { id: "f1", space: "me", parent: null, kind: "file", name: "발표 녹화.mp4", ext: "mp4", fileType: "other", size: 90000, viewable: true, version: "v1", createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString(), createdByName: "교사", modifiedByName: "교사", can: { change: true, edit: true }, versions: 1, totalBytes: 90000 };
  const space = { id: "me", type: "user", name: "", canWrite: true, canManage: true, used: 90000, limit: 5e9, readers: null };
  let film = null;
  let signed = 0;
  await page.route("**/api/schools/**", async (route) => {
    const answer = await route.fetch();
    const text = await answer.text();
    await route.fulfill({ response: answer, body: text.replace(/("academyFeatures":\{)/g, '$1"driveEnabled":true,').replace(/,"driveEnabled":false/g, "") });
  });
  await page.route("**/api/drive/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const rest = pathname.split("/api/drive")[1];
    say("드라이브", `${request.method()} ${rest}`);
    const answer = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "http://localhost:3030", "access-control-allow-credentials": "true" }, body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.continue();
    if (request.method() === "POST" && rest === "/files") {
      film = request.postDataBuffer();
      say("올린 크기", film?.length ?? null);
      return answer({ item });
    }
    if (rest === "/spaces") return answer({ me: space, boards: [] });
    if (rest.startsWith("/spaces/")) return answer(space);
    if (rest === "/items") return answer({ space, path: [], items: film ? [item] : [], nextCursor: null });
    if (rest === "/items/f1/signed") {
      signed += 1;
      return answer({ preSignedUrl: `http://localhost:3030/film-${signed}.mp4` });
    }
    if (rest === "/items/f1") return answer({ space, path: [], item });
    return answer({ item, thumbs: {}, items: [], versions: [] });
  });
  await page.route("**/film-*.mp4", (route) => route.fulfill({ status: 200, contentType: "video/mp4", body: film }));
  await page.goto(`${HOME}boards`);
  await page.getByRole("button", { name: /^교무보드/ }).click();
  await page.locator("#content").getByText("문서", { exact: true }).click();
  await page.getByRole("button", { name: "새 문서" }).click();
  await page.getByRole("menuitem", { name: "발표", exact: true }).click();
  await expect(page.getByRole("button", { name: "발표하기" }).first()).toBeVisible({ timeout: 20_000 });
  return page;
};
const look = (page) =>
  page.evaluate(async () => {
    const blob = window.madeVideo;
    const video = Object.assign(document.createElement("video"), { muted: true, src: URL.createObjectURL(blob) });
    await new Promise((resolve, reject) => Object.assign(video, { onloadeddata: resolve, onerror: () => reject(new Error(`열지 못함 ${video.error?.message}`)) }));
    const told = video.duration;
    const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    const frames = [];
    const pictures = [];
    video.onseeked = null;
    await video.play();
    const from = performance.now();
    while (!video.ended && performance.now() - from < 12_000) {
      pen.drawImage(video, 0, 0, 320, 180);
      const at = (x, y) => Array.from(pen.getImageData(x, y, 1, 1).data.slice(0, 3)).join(",");
      frames.push([Number(video.currentTime.toFixed(2)), at(20, 20), at(160, 90), at(282, 142), at(160, 170)]);
      if (pictures.length < 12 && frames.length % 4 === 1) pictures.push(canvas.toDataURL("image/jpeg", 0.5).split(",")[1]);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    let loud = null;
    try {
      const sound = await new AudioContext().decodeAudioData(await blob.arrayBuffer());
      const wave = sound.getChannelData(0);
      loud = { length: sound.duration, loudest: wave.reduce((max, one) => Math.max(max, Math.abs(one)), 0) };
    } catch (error) {
      loud = String(error);
    }
    return { type: blob.type, size: blob.size, told, end: video.currentTime, width: video.videoWidth, height: video.videoHeight, loud, frames, pictures };
  });
const report = async (page, name) => {
  const { pictures, ...facts } = await look(page);
  say(name, facts);
  pictures.forEach((one, index) => console.log(`[그림] ${name}-${index} ${one}`));
  return facts;
};

test("PC: 얼굴과 마이크, 쪽 넘김, 멈춤, 이름", async ({ openAs }) => {
  const page = await openDeck(openAs);
  const paintPage = async (color) => {
    await page.getByRole("tab", { name: "디자인" }).click();
    await page.getByRole("button", { name: "배경색" }).click();
    await page.getByTitle(color, { exact: true }).click();
  };
  await paintPage("#EF4444");
  await page.getByRole("tab", { name: "홈" }).click();
  await page.getByLabel("새 슬라이드").selectOption("titleContent");
  await paintPage("#3B82F6");
  await page.getByLabel("화면 전환", { exact: true }).selectOption("push");
  await page.getByRole("button", { name: "발표하기" }).first().click();
  const show = page.getByRole("dialog", { name: "발표하기" });
  await expect(show).toBeVisible();
  await page.keyboard.press("Home");
  await show.hover();
  await show.getByRole("button", { name: "녹화" }).click();
  await show.getByRole("switch", { name: "얼굴" }).click();
  await expect(show.locator("video")).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, "pc-고르기");
  await show.getByRole("button", { name: "시작" }).click();
  await expect(show.getByRole("button", { name: "마침" })).toBeVisible();
  say("온 화면", await page.evaluate(() => !!document.fullscreenElement));
  await page.waitForTimeout(1500);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1500);
  await picture(page, "pc-녹화");
  await show.getByRole("button", { name: "멈춤" }).click();
  await page.waitForTimeout(1500);
  await show.getByRole("button", { name: "계속" }).click();
  await page.waitForTimeout(1000);
  say("시각", await show.locator("time").textContent());
  await show.getByRole("button", { name: "마침" }).click();
  const result = page.getByRole("dialog", { name: "녹화한 발표" });
  await expect(result).toBeVisible();
  await result.getByRole("textbox").fill("우리 반 발표 1");
  await expect(result.getByRole("textbox")).toHaveValue("우리 반 발표 1");
  await page.waitForTimeout(500);
  await picture(page, "pc-마침");
  const facts = await report(page, "pc");
  expect(facts.width).toBe(1280);
  const [file] = await Promise.all([page.waitForEvent("download"), result.getByRole("button", { name: "내려받기" }).click()]);
  say("파일", file.suggestedFilename());
  await result.getByRole("button", { name: "드라이브에 저장" }).click();
  await expect(result.getByRole("button", { name: /저장했어요/ })).toBeVisible();
  await picture(page, "pc-저장");
  page.on("dialog", (dialog) => { say("묻는 창", dialog.message()); void dialog.accept(); });
  await result.getByRole("button", { name: /저장했어요/ }).click();
  await page.waitForTimeout(3000);
  await picture(page, "드라이브");
  await page.goto(`${HOME}boards?drive=me&open=f1#materials`);
  const playing = page.locator("video");
  await expect(playing).toBeVisible();
  await page.waitForTimeout(1500);
  await picture(page, "드라이브-재생");
  say("드라이브 영상", await page.evaluate(() => Array.from(document.querySelectorAll("video")).map((one) => [one.src, one.duration, one.readyState, one.error?.message ?? null])));
});

/** 새 창은 이 시험에서 찍히지 않아, 그 창의 내용을 새 화면에 옮겨 찍는다 */
const deskPicture = async (page, desk, name) => {
  const html = await desk.evaluate(() => {
    const copy = document.documentElement.cloneNode(true);
    copy.querySelectorAll("link").forEach((one) => one.remove());
    return copy.outerHTML;
  });
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 1000, height: 640 });
  await sheet.setContent(html, { waitUntil: "commit" });
  await sheet.waitForTimeout(500);
  await picture(sheet, name);
  await sheet.close();
};

test("발표자 화면에서 녹화", async ({ openAs }) => {
  const page = await openDeck(openAs);
  await page.getByRole("button", { name: "발표하기" }).first().click();
  const show = page.getByRole("dialog", { name: "발표하기" });
  await show.hover();
  const [desk] = await Promise.all([page.waitForEvent("popup"), show.getByRole("button", { name: "발표자 화면" }).click()]);
  desk.on("console", (line) => say("발표자 콘솔", line.text()));
  await desk.waitForTimeout(4000);
  say("발표자 창", await page.evaluate(() => ({ links: document.head.querySelectorAll('link[rel="stylesheet"]').length, wide: !!document.fullscreenElement })));
  say("발표자 창 안", await desk.evaluate(() => ({ url: location.href, base: document.baseURI, body: document.body.innerHTML.length, head: Array.from(document.head.querySelectorAll("link")).map((one) => [one.href, !!one.sheet]) })));
  // 요청을 가로채는 시험에서는 새 창의 스타일 파일이 오지 않는다. 내용을 넣고 온 것으로 알린다.
  const css = await page.evaluate(async () => (await Promise.all(Array.from(document.head.querySelectorAll('link[rel="stylesheet"]')).map(async ({ href }) => (await fetch(href)).text()))).join("\n"));
  await desk.evaluate((text) => {
    document.head.append(Object.assign(document.createElement("style"), { textContent: text }));
    document.head.querySelectorAll("link").forEach((one) => one.dispatchEvent(new Event("load")));
  }, css);
  await desk.getByRole("button", { name: "녹화" }).click({ timeout: 10_000 });
  await deskPicture(page, desk, "발표자-고르기");
  await desk.getByRole("button", { name: "시작" }).click();
  await page.waitForTimeout(1500);
  await deskPicture(page, desk, "발표자-녹화");
  await expect(page.getByRole("button", { name: "마침" })).toHaveCount(0);
  await desk.getByRole("button", { name: "마침" }).click();
  await expect(desk.getByRole("dialog", { name: "녹화한 발표" })).toBeVisible();
  await desk.waitForTimeout(500);
  await deskPicture(page, desk, "발표자-마침");
  await report(page, "발표자");
});

test("휴대폰 크기: 끝내기를 누르면 영상을 먼저 보인다", async ({ openAs }) => {
  const page = await openDeck(openAs, { width: 390, height: 780 });
  await page.getByRole("button", { name: "발표하기" }).first().click();
  const show = page.getByRole("dialog", { name: "발표하기" });
  await show.hover();
  await show.getByRole("button", { name: "녹화" }).click();
  await show.getByRole("switch", { name: "얼굴" }).click();
  await page.waitForTimeout(400);
  await picture(page, "폰-고르기");
  await show.getByRole("button", { name: "시작" }).click();
  await page.waitForTimeout(1500);
  await show.getByRole("button", { name: "얼굴 자리 옮기기" }).click();
  await page.waitForTimeout(1000);
  await picture(page, "폰-녹화");
  await show.getByRole("button", { name: "끝내기" }).click();
  await expect(page.getByRole("dialog", { name: "녹화한 발표" })).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, "폰-마침");
  await report(page, "폰");
});
