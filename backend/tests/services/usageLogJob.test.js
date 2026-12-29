/** 하루 한 번 접근 기록을 세는 것. 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { gzipSync } from "zlib";
import { s3 } from "../helpers/driveWorld.js";
import { conn } from "../../src/_database/mongodb/index.js";
import { countLogs } from "../../src/services/usage/logJob.js";

const HOME = "haetsal";

beforeAll(() => {
  conn[HOME] = {}; // 있는 학원인지만 본다
});
afterAll(() => {
  delete conn[HOME];
});
beforeEach(() => {
  s3.files.clear();
  s3.storedAt.clear();
});

describe("접근 기록 세기", () => {
  const now = new Date("2026-12-30T04:20:00Z");
  const put = (key, text, storedAt = now) => {
    s3.files.set(key, text);
    s3.storedAt.set(key, storedAt);
  };

  test("지난 이틀만, 주소의 학원마다 사람과 봇을 나눠 센다", async () => {
    const line = (date, path, agent = "Mozilla/5.0") => [date, "100", "GET", path, agent].join("\t");
    const head = "#Fields: date sc-bytes cs-method cs-uri-stem cs(User-Agent)";
    put("visits/1", [head, line("2026-12-29", `/${HOME}/login`), line("2026-12-29", `/${HOME}`, "GPTBot/1.3"), line("2026-12-27", `/${HOME}`)].join("\n"));
    put("visits/2", [head, line("2026-12-29", `/${HOME}/login`), line("2026-12-28", "/nowhere")].join("\n"));
    put("visits/old", [head, line("2026-12-29", `/${HOME}/login`)].join("\n"), new Date("2026-12-27T23:00:00Z"));
    const counted = await countLogs("logs", "visit", now);
    expect(counted.get(HOME)).toEqual([
      { date: "2026-12-29", key: "person", count: 2, bytes: 200 },
      { date: "2026-12-29", key: "bot:GPTBot", count: 1, bytes: 100 },
    ]);
    expect(counted.get("root")).toEqual([{ date: "2026-12-28", key: "person", count: 1, bytes: 100 }]);
  });

  test("압축해 온 기록도 읽는다", async () => {
    put("visits/1.gz", gzipSync(`#Fields: date sc-bytes cs-method cs-uri-stem\n2026-12-29\t9\tGET\t/${HOME}`));
    expect((await countLogs("logs", "visit", now)).get(HOME)).toEqual([{ date: "2026-12-29", key: "other", count: 1, bytes: 9 }]);
  });

  test("파일은 저장 용량과 같은 분류로 센다", async () => {
    const line = (key) => `o b [29/Dec/2026:00:00:38 +0000] 192.0.2.3 - 3E REST.GET.OBJECT ${key} "GET /x HTTP/1.1" 200 - 500 500 7 6 "-" "Mozilla/5.0" - h SigV4 C QueryString b.s3 TLSv1.2 - -`;
    put("files/1", [line(`${HOME}/drive/a.pdf`), line(`${HOME}/drive/b.pdf`), line(`thumb/${HOME}/c.png`)].join("\n"));
    expect((await countLogs("logs", "file", now)).get(HOME)).toEqual([
      { date: "2026-12-29", key: "drive", count: 2, bytes: 1000 },
      { date: "2026-12-29", key: "thumbs", count: 1, bytes: 500 },
    ]);
  });
});
