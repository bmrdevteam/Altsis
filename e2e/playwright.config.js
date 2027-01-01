import { defineConfig } from "@playwright/test";

/**
 * 빌드한 화면과 실제 서버를 이 컴퓨터의 빈 DB에 붙여 띄운다. 아래 값은 모두 시험용이고 비밀값이 아니다.
 * DB·Redis 주소를 환경 변수로 바꿀 수 없게 둔다: 시드가 demo 학원을 지우고 다시 만들기 때문이다.
 */
const WEB = "http://localhost:3030";
const BACKEND_ENV = {
  NODE_ENV: "development",
  URL: WEB,
  SERVER_PORT: "8080",
  DB_URL: "mongodb://127.0.0.1:27017",
  REDIS_URL: "redis://127.0.0.1:6379",
  session_key: "e2e",
  saltRounds: "4",
  GOOGLE_CLIENT_ID: "e2e",
  s3_region: "ap-northeast-2",
  s3_bucket: "e2e",
  s3_accessKeyId: "e2e",
  s3_secretAccessKey: "e2e",
  s3_bucket2: "e2e",
  s3_accessKeyId2: "e2e",
  s3_secretAccessKey2: "e2e",
  // backend/env.js(jest)와 같은 공개된 시험용 열쇠
  ENCKEY_A: "RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=",
  SIGKEY_A:
    "DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==",
  ENCKEY_E: "RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=",
  SIGKEY_E:
    "DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==",
};

export default defineConfig({
  testDir: "tests", testMatch: "voice.spec.js",
  timeout: 150_000,
  expect: { timeout: 10_000 },
  // 시험마다 만지는 자료가 달라 함께 돌려도 된다.
  fullyParallel: true,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: WEB,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "off",
    screenshot: "only-on-failure",
    // 브라우저를 내려받을 수 없는 곳에서는 이미 있는 크롬을 가리킨다.
    launchOptions: {
      executablePath: process.env.E2E_BROWSER_PATH || undefined,
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${process.cwd()}/tests/voice.wav`],
    },
  },
  // 이미 떠 있는 서버는 쓰지 않는다: 다른 DB를 보는 개발 서버에 시험 글을 남기지 않게.
  webServer: [
    {
      command:
        "node scripts/seedLocalAgentDemo.js --all-features --scripted && node src/index.js",
      cwd: "../backend",
      env: BACKEND_ENV,
      port: 8080,
      reuseExistingServer: false,
    },
    {
      command: "node serveBuild.js",
      env: { PORT: "3030" },
      port: 3030,
      reuseExistingServer: false,
    },
  ],
});
