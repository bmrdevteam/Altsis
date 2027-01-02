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
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      if (blob.type?.startsWith("video/")) window.madeVideo = blob;
      return make(blob);
    };
  });
  if (size) await page.setViewportSize(size);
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
  await page.getByLabel("새 슬라이드").selectOption("titleContent");
  await page.getByRole("tab", { name: "디자인" }).click();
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
  await result.getByRole("button", { name: "닫기" }).click();
  await expect(show).toBeVisible();
});

test("발표자 화면에서 녹화", async ({ openAs }) => {
  const page = await openDeck(openAs);
  await page.getByRole("button", { name: "발표하기" }).first().click();
  const show = page.getByRole("dialog", { name: "발표하기" });
  await show.hover();
  const [desk] = await Promise.all([page.waitForEvent("popup"), show.getByRole("button", { name: "발표자 화면" }).click()]);
  await desk.getByRole("button", { name: "녹화" }).click();
  await picture(desk, "발표자-고르기");
  await desk.getByRole("button", { name: "시작" }).click();
  await page.waitForTimeout(1500);
  await picture(desk, "발표자-녹화");
  await expect(page.getByRole("button", { name: "마침" })).toHaveCount(0);
  await desk.getByRole("button", { name: "마침" }).click();
  await expect(desk.getByRole("dialog", { name: "녹화한 발표" })).toBeVisible();
  await desk.waitForTimeout(500);
  await picture(desk, "발표자-마침");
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
