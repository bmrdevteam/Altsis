/**
 * 학교 로고: 내 정보의 소속 학교에 로고를 붙이고, 올리고 지울 때 전의 파일을 치운다.
 */
import { removeLogo, updateLogo } from "../../src/controllers/schoolLogo.js";
import { profileS3 } from "../../src/_s3/profileBucket.js";
import { School } from "../../src/models/index.js";
import { tryCommitUpload } from "../../src/services/academyStorage.js";
import { deleteLogoFile, withSchoolLogos } from "../../src/services/schoolLogos.js";

let mockUpload;
jest.mock("../../src/models/index.js", () => ({ School: jest.fn() }));
jest.mock("../../src/_s3/profileBucket.js", () => ({ profileBucket: "pictures", profileS3: { deleteObject: jest.fn() } }));
jest.mock("../../src/_s3/schoolLogoMulter.js", () => ({
  schoolLogoMulter: { single: () => (req, res, next) => mockUpload(req, next) },
}));
jest.mock("../../src/services/academyStorage.js", () => ({ tryCommitUpload: jest.fn() }));

const url = (key) => `https://pictures.s3.ap-northeast-2.amazonaws.com/${key}`;
const OLD = "original/alpha/schools/s1/old.png";
const NEW = "original/alpha/schools/s1/new.png";

/** find·findByIdAndUpdate 뒤에 붙는 select·lean */
const query = (value) => ({ select: () => ({ lean: async () => value }) });
const answer = () => {
  const res = { status: jest.fn(() => res), send: jest.fn(() => res) };
  return res;
};
const request = () => ({ user: { academyId: "alpha" }, params: { _id: "s1" } });
const deletedKeys = () => profileS3.deleteObject.mock.calls.map(([{ Key }]) => Key);

let update;
beforeEach(() => {
  update = jest.fn(() => query({ _id: "s1", logo: url(OLD) }));
  School.mockReturnValue({ findByIdAndUpdate: update });
  profileS3.deleteObject.mockReturnValue({ promise: async () => ({}) });
  tryCommitUpload.mockResolvedValue(true);
  mockUpload = (req, next) => {
    req.file = { location: url(NEW), size: 10 };
    return next();
  };
});

describe("내 정보의 소속 학교", () => {
  const user = { _id: "u1", schools: [{ school: "s1", schoolName: "달빛고" }, { school: "s2", schoolName: "솔숲중" }] };

  test("로고가 있는 학교에만 붙고, 한 번만 읽는다", async () => {
    const find = jest.fn(() => query([{ _id: "s1", logo: url(OLD) }]));
    School.mockReturnValue({ find });
    const { schools } = await withSchoolLogos("alpha", user);
    expect(schools).toEqual([{ ...user.schools[0], logo: url(OLD) }, user.schools[1]]);
    expect(find).toHaveBeenCalledTimes(1);
  });

  test("로고를 읽지 못해도 내 정보는 그대로 온다", async () => {
    School.mockImplementation(() => {
      throw new Error("down");
    });
    expect(await withSchoolLogos("alpha", user)).toBe(user);
  });

  test("소속 학교가 없으면 읽지 않는다", async () => {
    expect(await withSchoolLogos("alpha", { schools: [] })).toEqual({ schools: [] });
    expect(School).not.toHaveBeenCalled();
  });
});

describe("올리기와 지우기", () => {
  test("올리면 새 주소를 저장하고 전의 파일을 지운다", async () => {
    const res = answer();
    await updateLogo(request(), res);
    expect(update).toHaveBeenCalledWith("s1", { $set: { logo: url(NEW) } });
    expect(res.send).toHaveBeenCalledWith({ logo: url(NEW) });
    expect(deletedKeys()).toEqual([OLD]);
  });

  test("받지 않는 형식이면 저장하지 않는다", async () => {
    mockUpload = (req, next) => next(Object.assign(new Error("x"), { code: "INVALID_FILE_TYPE" }));
    const res = answer();
    await updateLogo(request(), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(update).not.toHaveBeenCalled();
  });

  test("용량이 넘쳤으면 거기서 멈춘다", async () => {
    tryCommitUpload.mockResolvedValue(false);
    await updateLogo(request(), answer());
    expect(update).not.toHaveBeenCalled();
  });

  test("없는 학교면 방금 올린 파일을 지운다", async () => {
    update.mockReturnValue(query(null));
    const res = answer();
    await updateLogo(request(), res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(deletedKeys()).toEqual([NEW]);
  });

  test("지우면 값과 파일이 함께 없어진다", async () => {
    const res = answer();
    await removeLogo(request(), res);
    expect(update).toHaveBeenCalledWith("s1", { $unset: { logo: 1 } });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(deletedKeys()).toEqual([OLD]);
  });
});

test("다른 학원의 파일이나 로고가 아닌 파일은 지우지 않는다", async () => {
  await deleteLogoFile("alpha", url("original/beta/schools/s9/a.png"));
  await deleteLogoFile("alpha", url("original/alpha/u1/profile.png"));
  await deleteLogoFile("alpha", "주소 아님");
  expect(profileS3.deleteObject).not.toHaveBeenCalled();
});
