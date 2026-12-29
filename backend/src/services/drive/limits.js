/** 자료 드라이브의 한도와 오류. 서버의 다른 파일을 부르지 않는다. */
const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const DAY = 24 * 60 * 60 * 1000;

export const DRIVE_LIMITS = Object.freeze({
  /** 파일 하나 */
  fileBytes: 50 * MIB,
  /** 화면의 편집기로 열어 저장하는 파일 하나 */
  editBytes: 20 * MIB,
  /** 처음 원본 말고 남기는 버전의 수 */
  versions: 30,
  /** 같은 사람이 이 안에 다시 저장하면 버전을 새로 늘리지 않는다 */
  sameEditMs: 10 * 60 * 1000,
  /** 찾기에 쓰려고 뽑아 두는 글의 길이, 화면에 글자만 보일 때의 길이 */
  searchText: 50000,
  viewText: 300000,
  thumbBytes: 60 * 1024,
  /** 한 번에 고르는 수(업로드 확인·이동·사본·버리기) */
  batch: 100,
  /** 옮기는 폴더 안에 든 수 */
  moveItems: 2000,
  /** 사본을 만드는 폴더 안에 든 수. S3 복사를 하나씩 해서 옮기기보다 작다 */
  copyItems: 500,
  depth: 10,
  nameLength: 120,
  pageSize: 100,
  searchResults: 50,
  trashMs: 30 * DAY,
  /** 끝나지 않은 업로드·사본을 치우기까지 */
  pendingMs: DAY,
});

/** 한 사람이 쓸 수 있는 내 자료의 처음 값. 학교 관리자가 바꾼다(School.driveLimits). */
export const DEFAULT_USER_BYTES = Object.freeze({ teacher: 5 * GIB, student: 1 * GIB });
/** 관리자가 정할 수 있는 범위 */
export const USER_BYTES_RANGE = Object.freeze({ min: 0, max: 1024 * GIB });

/** 학원 백업의 이름(utils/zonedStamp.js backupStamp). S3 키에 넣으므로 이 모양만 받는다. */
export const DRIVE_BACKUP_TITLE = /^\d{4}-\d{2}-\d{2}_\d{2}:\d{2}:\d{2}\.\d{3}$/;

/** 화면이 사전(common:err.<코드>)에서 글을 찾는 오류. */
export class DriveError extends Error {
  constructor(status, code) {
    super(code);
    this.name = "DriveError";
    this.status = status;
    this.code = code;
  }
}

/** 없거나 볼 수 없는 것. 둘을 구분해 주지 않는다. */
export const notFound = () => new DriveError(404, "DRIVE_NOT_FOUND");
export const denied = () => new DriveError(403, "PERMISSION_DENIED");
export const invalid = (field) => new DriveError(400, `${field.toUpperCase()}_INVALID`);
