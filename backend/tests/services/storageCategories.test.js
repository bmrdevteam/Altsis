/**
 * 파일 버킷에 올리는 경로(_s3의 multer 키)는 모두 학원 저장 용량 분류에 들어 있어야 한다.
 * 웹앱(apps/)이 빠져 사용량 집계와 한도에서 새던 일(2026-12-19 점검)이 다시 생기지 않게 센다.
 */
import fs from "fs";
import path from "path";

const SRC = path.join(__dirname, "../../src");
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");

/** 키 글자에서 `${...academyId}/<칸>/` 모양의 칸 이름. 프로필 버킷(original/, thumb/)은 따로 센다. */
const uploadSegments = () => {
  const segments = new Set();
  for (const file of fs.readdirSync(path.join(SRC, "_s3"))) {
    if (!file.endsWith("Multer.js")) continue;
    const text = read(`_s3/${file}`);
    for (const m of text.matchAll(/`\$\{[^}]*academyId\}\/([a-z][a-z-]*)\//g)) segments.add(m[1]);
  }
  return segments;
};

const categorySegments = () => {
  const text = read("services/academyStorage.js");
  const block = text.slice(text.indexOf("FILE_STORAGE_CATEGORIES"), text.indexOf("PROFILE_STORAGE_CATEGORIES"));
  return new Set([...block.matchAll(/`\$\{id\}\/([a-z][a-z-]*)\/`/g)].map((m) => m[1]));
};

test("모든 업로드 경로가 저장 용량 분류에 있다", () => {
  const uploads = uploadSegments();
  expect(uploads.has("apps")).toBe(true);
  const categories = categorySegments();
  const missing = [...uploads].filter((seg) => !categories.has(seg));
  expect(missing).toEqual([]);
});
