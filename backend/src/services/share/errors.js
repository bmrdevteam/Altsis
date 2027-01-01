/** 외부 공유와 계정 없이 내기(services/guest)의 오류. status와 문장(messages/sentences)의 종류, 문장에 넣을 값을 싣는다. */
export class ShareError extends Error {
  constructor(status, kind, params) {
    super(kind);
    this.name = "ShareError";
    this.status = status;
    this.kind = kind;
    this.params = params;
  }
}

/** 없거나, 끊겼거나, 볼 수 없는 것. 까닭을 가르지 않는다. */
export const missing = () => new ShareError(404, "shareNotFound");
export const refused = () => new ShareError(403, "shareNotAllowed");
