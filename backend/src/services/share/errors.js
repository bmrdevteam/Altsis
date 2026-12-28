/** 외부 공유의 오류. status와 문장(messages/sentences)의 종류를 싣는다. */
export class ShareError extends Error {
  constructor(status, kind) {
    super(kind);
    this.name = "ShareError";
    this.status = status;
    this.kind = kind;
  }
}

/** 없거나, 끊겼거나, 볼 수 없는 것. 까닭을 가르지 않는다. */
export const missing = () => new ShareError(404, "shareNotFound");
export const refused = () => new ShareError(403, "shareNotAllowed");
