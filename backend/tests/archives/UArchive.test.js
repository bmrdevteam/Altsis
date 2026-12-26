/**
 *
 * PUT /archives/:_id (아카이브 수정)
 */
import httpMocks from "node-mocks-http";
import * as archives from "@controllers/archives";
import * as bulkLocks from "@controllers/archiveBulkLocks";
import {
  acquireArchiveBulkLock,
  ArchiveBulkLockError,
  readArchiveBulkLock,
} from "../../src/services/archiveBulkLock.js";

jest.mock("@models/Archive");
jest.mock("@models/School");
jest.mock("@models/Registration");
jest.mock("../../src/services/archiveBulkLock.js", () => ({
  readArchiveBulkLock: jest.fn(),
  acquireArchiveBulkLock: jest.fn(),
  renewArchiveBulkLock: jest.fn(),
  releaseArchiveBulkLock: jest.fn(),
  ArchiveBulkLockError: class ArchiveBulkLockError extends Error {
    constructor() {
      super("ARCHIVE_BULK_LOCK_UNAVAILABLE");
      this.name = "ArchiveBulkLockError";
    }
  },
}));

import { Archive } from "@models/Archive.js";
import { School } from "@models/School.js";
import { Registration } from "@models/Registration.js";
import mongoose from "mongoose";

const studnetRID = "646cd3180e6d1dd0ea8894dc";

const req = httpMocks.createRequest({
  params: {
    _id: "646cd1c6077562593e9fdbbf",
  },
  user: {
    _id: "646cd300db64e85e165a26ee", // teacher
    academyId: "garisan",
  },
  body: {
    label: "인적 사항",
    data: { 이름: "이원서" },
    registration: studnetRID,
  },
});
const res = httpMocks.createResponse();

const expectedValue = {
  "인적 사항": {
    이름: "이원서",
  },
};

describe("PUT /archives/:_id (아카이브 조회 기능)", () => {
  it("archive가 없는 경우 404 반환", async () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValue(undefined),
      };
    });
    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(404);
    expect(res._getData().message).toBe("ARCHIVE_NOT_FOUND");
  });

  it("school이 없는 경우 404 반환", async () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          school: "646cd5e33080ffb2799c2bcc",
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValue(undefined),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(404);
    expect(res._getData().message).toBe("SCHOOL_NOT_FOUND");
  });

  it("school.formArchive.data['인적사항']이 없는 경우 404 반환", async () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          school: "646cd5e33080ffb2799c2bcc",
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValue({
          _id: "646cd5e33080ffb2799c2bcc",
          formArchive: [{ label: "동아리 활동" }, { label: "독서 활동" }],
        }),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(404);
    expect(res._getData().message).toBe("FORMARCHIVE_ITEM_NOT_FOUND");
  });
});

describe("formArchiveItem.authTeacher==='viewAndEditStudents'", () => {
  const setup = () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          user: "646d61f66b31dd8e289659d6",
          school: "646cd5e33080ffb2799c2bcc",
          data: {
            "인적 사항": {
              이름: "이이이",
              나이: "12",
            },
            봉사활동: [{ 무엇을: "봉사를" }],
          },
          save: jest.fn().mockResolvedValue(true),
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd5e33080ffb2799c2bcc",
          formArchive: [
            { label: "동아리 활동" },
            { label: "독서 활동" },
            { label: "인적 사항", authTeacher: "viewAndEditStudents" },
          ],
        }),
      };
    });
  };
  it("studentRegistration이 없는 경우 403 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce(undefined),
      };
    });
    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(res._getData().message).toBe("PERMISSION_DENIED");
  });

  it("teacherRegistration이 없는 경우 403 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({ user: "646d61f66b31dd8e289659d6", school: "646cd5e33080ffb2799c2bcc" }),
        findOne: jest.fn().mockResolvedValueOnce(undefined),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(res._getData().message).toBe("PERMISSION_DENIED");
  });

  it("archive 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({ user: "646d61f66b31dd8e289659d6", school: "646cd5e33080ffb2799c2bcc" }),
        findOne: jest.fn().mockResolvedValueOnce({}),
      };
    });

    await archives.updateByRegistration(req, res);
    const { archive } = res._getData();
    expect(res._getStatusCode()).toBe(200);
    expect(archive.data).toEqual(expectedValue);
  });
});

describe("formArchiveItem.authTeacher==='viewAndEditMyStudents'", () => {
  const setup = () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          user: "646d61f66b31dd8e289659d6",
          school: "646cd5e33080ffb2799c2bcc",
          data: {
            "인적 사항": {
              이름: "이이이",
              나이: "12",
            },
            봉사활동: [{ 무엇을: "봉사를" }],
          },
          save: jest.fn().mockResolvedValue(true),
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd5e33080ffb2799c2bcc",
          formArchive: [
            { label: "동아리 활동" },
            { label: "독서 활동" },
            { label: "인적 사항", authTeacher: "viewAndEditMyStudents" },
          ],
        }),
      };
    });
  };
  it("studentRegistration이 없는 경우 404 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce(undefined),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(res._getData().message).toBe("PERMISSION_DENIED");
  });

  it("요청자가 studentRegistration의 담임도 아니고 부담임도 아닌 경우 403 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({ user: "646d61f66b31dd8e289659d6", school: "646cd5e33080ffb2799c2bcc" }),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(res._getData().message).toBe("PERMISSION_DENIED");
  });

  it("담임인 경우 archive 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          user: "646d61f66b31dd8e289659d6",
          school: "646cd5e33080ffb2799c2bcc",
          teacher: mongoose.Types.ObjectId("646cd300db64e85e165a26ee"),
        }),
      };
    });

    await archives.updateByRegistration(req, res);
    const { archive } = res._getData();

    expect(res._getStatusCode()).toBe(200);
    expect(archive.data).toEqual(expectedValue);
  });

  it("부담임인 경우 archive 반환", async () => {
    setup();
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          user: "646d61f66b31dd8e289659d6",
          school: "646cd5e33080ffb2799c2bcc",
          subTeacher: mongoose.Types.ObjectId("646cd300db64e85e165a26ee"),
        }),
      };
    });

    await archives.updateByRegistration(req, res);
    const { archive } = res._getData();

    expect(res._getStatusCode()).toBe(200);
    expect(archive.data).toEqual(expectedValue);
  });
});

describe("본문 등록이 이 기록의 학생 것이 아닐 때 (공동 작업은 유지)", () => {
  const archiveOf = (authTeacher) => {
    const save = jest.fn().mockResolvedValue(true);
    Archive.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        _id: "646cd1c6077562593e9fdbbf",
        user: "646d61f66b31dd8e289659d6",
        school: "646cd5e33080ffb2799c2bcc",
        data: { "인적 사항": { 이름: "이이이" } },
        save,
      }),
    }));
    School.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        _id: "646cd5e33080ffb2799c2bcc",
        formArchive: [{ label: "인적 사항", authTeacher }],
      }),
    }));
    return save;
  };
  const run = async () => {
    const response = httpMocks.createResponse();
    await archives.updateByRegistration(req, response);
    return response;
  };

  it("담임 교사가 자기 반 다른 학생 등록을 내밀어 이 기록을 고치려 하면 403", async () => {
    const save = archiveOf("viewAndEditMyStudents");
    Registration.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        user: "646d61f66b31dd8e28960000", // 다른 학생
        school: "646cd5e33080ffb2799c2bcc",
        teacher: mongoose.Types.ObjectId("646cd300db64e85e165a26ee"),
      }),
    }));
    const response = await run();
    expect(response._getStatusCode()).toBe(403);
    expect(response._getData().message).toBe("PERMISSION_DENIED");
    expect(save).not.toHaveBeenCalled();
  });

  it("학기 교사가 다른 학생 등록을 내밀어 이 기록을 고치려 하면 403", async () => {
    const save = archiveOf("viewAndEditStudents");
    const findOne = jest.fn().mockResolvedValue({});
    Registration.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        user: "646d61f66b31dd8e28960000",
        school: "646cd5e33080ffb2799c2bcc",
      }),
      findOne,
    }));
    const response = await run();
    expect(response._getStatusCode()).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it("같은 학생이라도 다른 학교 등록이면 403", async () => {
    const save = archiveOf("viewAndEditMyStudents");
    Registration.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        user: "646d61f66b31dd8e289659d6",
        school: "646cd5e33080ffb27990000",
        teacher: mongoose.Types.ObjectId("646cd300db64e85e165a26ee"),
      }),
    }));
    const response = await run();
    expect(response._getStatusCode()).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it("담임이 아닌 다른 교사도 학기 교사면 이 학생 기록을 함께 고칠 수 있다", async () => {
    archiveOf("viewAndEditStudents");
    Registration.mockImplementation(() => ({
      findById: jest.fn().mockResolvedValueOnce({
        user: mongoose.Types.ObjectId("646d61f66b31dd8e289659d6"),
        school: mongoose.Types.ObjectId("646cd5e33080ffb2799c2bcc"),
        teacher: mongoose.Types.ObjectId("646cd300db64e85e16500000"),
      }),
      findOne: jest.fn().mockResolvedValueOnce({ role: "teacher" }),
    }));
    const response = await run();
    expect(response._getStatusCode()).toBe(200);
    expect(response._getData().archive.data).toEqual(expectedValue);
  });
});

describe("formArchiveItem.authTeacher is invalid", () => {
  it("formArchiveItem.authTeacher가 유효하지 경우 400 반환", async () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          school: "646cd5e33080ffb2799c2bcc",
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd5e33080ffb2799c2bcc",
          formArchive: [
            { label: "동아리 활동" },
            { label: "독서 활동" },
            { label: "인적 사항", authTeacher: "undefined" },
          ],
        }),
      };
    });

    await archives.updateByRegistration(req, res);
    expect(res._getStatusCode()).toBe(400);
  });
});

describe("일괄 등록 잠금", () => {
  const schoolId = "646cd5e33080ffb2799c2bcc";

  const editableArchive = () => {
    Archive.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: "646cd1c6077562593e9fdbbf",
          user: "646d61f66b31dd8e289659d6",
          school: schoolId,
          data: { "인적 사항": { 이름: "이이이" } },
          save: jest.fn().mockResolvedValue(true),
        }),
      };
    });
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({
          _id: schoolId,
          formArchive: [
            { label: "인적 사항", authTeacher: "viewAndEditStudents" },
          ],
        }),
      };
    });
    Registration.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValueOnce({ user: "646d61f66b31dd8e289659d6", school: "646cd5e33080ffb2799c2bcc" }),
        findOne: jest.fn().mockResolvedValueOnce({}),
      };
    });
  };

  const managerSchool = () => {
    School.mockImplementation(() => {
      return {
        findById: jest.fn().mockResolvedValue({
          _id: schoolId,
          formArchive: [{ label: "인적 사항", authManager: "viewAndEdit" }],
        }),
      };
    });
  };

  it("다른 사람이 잠그면 409를 반환한다", async () => {
    editableArchive();
    readArchiveBulkLock.mockResolvedValue({
      userId: "someone-else",
      userName: "김선생",
      lockId: "lock-1",
    });
    const response = httpMocks.createResponse();
    await archives.updateByRegistration(req, response);
    expect(response._getStatusCode()).toBe(409);
    expect(response._getData().message).toBe("ARCHIVE_BULK_LOCK_HELD");
    expect(response._getData().holderName).toBe("김선생");
  });

  it("잠근 본인이면 저장한다", async () => {
    editableArchive();
    readArchiveBulkLock.mockResolvedValue({
      userId: req.user._id,
      userName: "관리자",
      lockId: "lock-1",
    });
    const response = httpMocks.createResponse();
    await archives.updateByRegistration(req, response);
    expect(response._getStatusCode()).toBe(200);
  });

  it("잠금이 없으면 저장한다", async () => {
    editableArchive();
    readArchiveBulkLock.mockResolvedValue(null);
    const response = httpMocks.createResponse();
    await archives.updateByRegistration(req, response);
    expect(response._getStatusCode()).toBe(200);
  });

  it("잠금 조회가 실패하면 503을 반환한다", async () => {
    editableArchive();
    readArchiveBulkLock.mockRejectedValue(new ArchiveBulkLockError());
    const response = httpMocks.createResponse();
    await archives.updateByRegistration(req, response);
    expect(response._getStatusCode()).toBe(503);
    expect(response._getData().message).toBe("ARCHIVE_BULK_LOCK_UNAVAILABLE");
  });

  it("학교 관리자가 아니면 잠금을 시작하지 못한다", async () => {
    managerSchool();
    const response = httpMocks.createResponse();
    const request = httpMocks.createRequest({
      user: {
        _id: "646cd300db64e85e165a26ee",
        academyId: "garisan",
        auth: "member",
        schools: [],
      },
      body: { school: schoolId, label: "인적 사항" },
    });
    await bulkLocks.acquireBulkLock(request, response);
    expect(response._getStatusCode()).toBe(403);
    expect(acquireArchiveBulkLock).not.toHaveBeenCalled();
  });

  it("학교 관리자는 잠금을 시작한다", async () => {
    managerSchool();
    acquireArchiveBulkLock.mockResolvedValue({
      acquired: true,
      lockId: "new-lock",
      userId: "admin-id",
      userName: "관리자",
    });
    const response = httpMocks.createResponse();
    const request = httpMocks.createRequest({
      user: {
        _id: "admin-id",
        academyId: "garisan",
        auth: "admin",
        userName: "관리자",
      },
      body: { school: schoolId, label: "인적 사항" },
    });
    await bulkLocks.acquireBulkLock(request, response);
    expect(response._getStatusCode()).toBe(200);
    expect(response._getData().lockId).toBe("new-lock");
  });

  it("이미 잠긴 양식은 409를 반환한다", async () => {
    managerSchool();
    acquireArchiveBulkLock.mockResolvedValue({
      acquired: false,
      holderId: "other",
      holderName: "김선생",
    });
    const response = httpMocks.createResponse();
    const request = httpMocks.createRequest({
      user: {
        _id: "admin-id",
        academyId: "garisan",
        auth: "admin",
        userName: "관리자",
      },
      body: { school: schoolId, label: "인적 사항" },
    });
    await bulkLocks.acquireBulkLock(request, response);
    expect(response._getStatusCode()).toBe(409);
    expect(response._getData().holderName).toBe("김선생");
  });
});
