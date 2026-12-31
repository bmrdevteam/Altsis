const mockGet = jest.fn();
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileBucket: "b", fileS3: { getObject: (args) => ({ promise: () => mockGet(args) }) }, signUrlForView: () => "", viewableFileUrl: () => "" }));

import { readGeneratedImage } from "../../src/services/alterImage.js";

const me = { academyId: "haetsal", userId: "u1" };
beforeEach(() => mockGet.mockReset().mockResolvedValue({ Body: Buffer.from("png") }));

test("내가 만든 그림만 읽는다", async () => {
  const got = await readGeneratedImage({ ...me, key: "haetsal/alter/generated/u1/mabc-12ef.jpg" });
  expect(got).toEqual({ bytes: Buffer.from("png"), mimeType: "image/jpeg" });
  for (const key of ["haetsal/alter/generated/u2/mabc-12ef.png", "other/alter/generated/u1/mabc-12ef.png", "haetsal/alter/generated/u1/../u2/a.png", "haetsal/alter/u1/a.png", "haetsal/alter/generated/u1/a.html", "", undefined, ["haetsal/alter/generated/u1/", "a.png"]]) {
    expect(await readGeneratedImage({ ...me, key })).toBeNull();
  }
  expect(mockGet).toHaveBeenCalledTimes(1);
});
