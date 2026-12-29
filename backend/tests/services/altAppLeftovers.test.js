/** 저장소에만 남은 웹앱 파일 세기. 읽기만 한다. */
const mockList = jest.fn();
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "bucket",
  fileS3: { listObjectsV2: (params) => ({ promise: () => mockList(params) }) },
}));

import { listLeftoverAppFiles } from "../../src/services/altAppLeftovers.js";

test("쓰고 있는 파일과 방금 올라온 파일은 빼고 끝까지 센다", async () => {
  const now = Date.parse("2026-12-28T00:00:00Z");
  const old = "2026-12-27T00:00:00Z";
  mockList.mockImplementation(async ({ ContinuationToken }) =>
    ContinuationToken
      ? { Contents: [{ Key: "acad/apps/f/3", Size: 7, LastModified: old }] }
      : {
          Contents: [
            { Key: "acad/apps/f/1", Size: 5, LastModified: old },
            { Key: "acad/apps/f/2", Size: 6, LastModified: "2026-12-27T23:59:00Z" },
          ],
          IsTruncated: true,
          NextContinuationToken: "next",
        }
  );
  expect(await listLeftoverAppFiles("acad", new Set(["acad/apps/f/1"]), now)).toEqual([{ key: "acad/apps/f/3", size: 7 }]);
});
