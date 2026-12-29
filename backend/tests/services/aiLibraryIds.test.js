/**
 * 라이브러리 조회에 모양이 틀린 id가 들어오면 DB에 묻지 않고 404로 답한다.
 * (예전에는 캐스팅 오류가 500 "서버 오류가 발생했습니다."로 나갔다.)
 */
const mockItemFindOne = jest.fn();
const mockSchoolFindById = jest.fn();

jest.mock("../../src/models/index.js", () => ({
  AiLibraryItem: () => ({ findOne: (...args) => mockItemFindOne(...args) }),
  School: () => ({ findById: (...args) => mockSchoolFindById(...args) }),
}));

jest.mock("../../src/services/aiLibraryChunks.js", () => ({
  deleteChunksForItem: jest.fn(),
  rebuildChunksForItem: jest.fn(),
}));

jest.mock("../../src/_s3/aiRefMulter.js", () => ({ schoolAiLibraryMulter: jest.fn() }));
jest.mock("../../src/services/academyStorage.js", () => ({ tryCommitUpload: jest.fn() }));

jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: {},
  fileBucket: "",
  signUrl: () => ({ preSignedUrl: "" }),
}));

import {
  deleteLibraryItemDoc,
  getLibraryItem,
  loadSchoolForLibrary,
  updateLibraryItemDoc,
} from "../../src/services/aiLibrary.js";
import { libraryFileUrl } from "../../src/services/aiLibraryFiles.js";

const SCHOOL = "507f1f77bcf86cd799439088";
const ITEM = "507f1f77bcf86cd799439011";
const user = { _id: "507f1f77bcf86cd799439099" };
const BAD_IDS = ["zzz", "", null, undefined, { $ne: null }, ["x"], "507f1f77bcf86cd79943901", 5];

describe("library ids", () => {
  beforeEach(() => {
    mockItemFindOne.mockReset();
    mockSchoolFindById.mockReset();
  });

  test("an item id that is not an id is answered as not found without a lookup", async () => {
    for (const itemId of BAD_IDS) {
      await expect(
        getLibraryItem({ academyId: "demo", schoolId: SCHOOL, userId: user._id, itemId })
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        libraryFileUrl({ academyId: "demo", schoolId: SCHOOL, userId: user._id, itemId })
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        updateLibraryItemDoc({
          academyId: "demo",
          school: { _id: SCHOOL },
          user,
          isStaff: true,
          itemId,
          body: { title: "x" },
        })
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        deleteLibraryItemDoc({ academyId: "demo", school: { _id: SCHOOL }, user, isStaff: true, itemId })
      ).rejects.toMatchObject({ status: 404 });
    }
    expect(mockItemFindOne).not.toHaveBeenCalled();
  });

  test("a school id that is not an id is answered as not found without a lookup", async () => {
    for (const schoolId of BAD_IDS) {
      await expect(loadSchoolForLibrary("demo", schoolId)).rejects.toMatchObject({ status: 404 });
    }
    expect(mockSchoolFindById).not.toHaveBeenCalled();
  });

  test("well-formed ids still reach the lookup", async () => {
    mockSchoolFindById.mockResolvedValue({ _id: SCHOOL });
    expect((await loadSchoolForLibrary("demo", SCHOOL))._id).toBe(SCHOOL);
    mockItemFindOne.mockReturnValue({
      lean: async () => ({ _id: ITEM, visibility: "school", owner: user._id }),
    });
    const item = await getLibraryItem({
      academyId: "demo",
      schoolId: SCHOOL,
      userId: user._id,
      itemId: ITEM,
    });
    expect(item._id).toBe(ITEM);
    expect(mockItemFindOne).toHaveBeenCalledWith({ _id: ITEM, school: SCHOOL });
  });
});
