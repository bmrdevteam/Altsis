/**
 * AlterOAuthGrant namespace
 * @namespace Models.AlterOAuthGrant
 * @description 외부 AI 앱 로그인(MCP OAuth)으로 만든 연결 하나. 사람·학기·앱에 묶인다.
 * 인가 코드·접근 토큰·리프레시 토큰은 원문 없이 sha256 해시만 둔다.
 * 설정 「AI 앱 연결」의 "연결된 앱" 한 줄이 이 문서 하나다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterOAuthGrantSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true, index: true },
    /** 연결이 쓰는 학기. 동의할 때 고른다. 요청마다 이 학기 권한을 다시 본다. */
    season: { type: mongoose.Types.ObjectId, required: true },
    /** sha256(client_id). client_id 원문은 길어서 두지 않는다. */
    clientKey: { type: String, required: true },
    clientName: { type: String, default: "" },
    redirectUri: { type: String, required: true },
    scope: { type: String, default: "" },
    /** RFC 8707 자원(이 서버의 MCP 주소). 다른 자원용 토큰은 받지 않는다. */
    resource: { type: String, required: true },

    codeHash: { type: String, default: null },
    codeChallenge: { type: String, default: null },
    codeExpiresAt: { type: Date, default: null },
    codeUsedAt: { type: Date, default: null },

    accessHash: { type: String, default: null },
    accessExpiresAt: { type: Date, default: null },
    refreshHash: { type: String, default: null },
    refreshExpiresAt: { type: Date, default: null },
    /** 바로 앞 리프레시 토큰. 다시 쓰이면 도난으로 보고 연결을 끊는다. */
    prevRefreshHash: { type: String, default: null },
    refreshedAt: { type: Date, default: null },

    /** 다시 동의하지 않고 쓸 수 있는 끝(90일). */
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    /** user | client | replay | replaced */
    revokedBy: { type: String, default: "" },
    /** 몽고 TTL로 지울 때. 코드를 안 바꾼 연결은 하루 뒤, 쓴 연결은 끝난 뒤 30일. */
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true }
);

alterOAuthGrantSchema.index({ codeHash: 1 }, { unique: true, partialFilterExpression: { codeHash: { $type: "string" } } });
alterOAuthGrantSchema.index({ accessHash: 1 }, { unique: true, partialFilterExpression: { accessHash: { $type: "string" } } });
alterOAuthGrantSchema.index({ refreshHash: 1 }, { unique: true, partialFilterExpression: { refreshHash: { $type: "string" } } });
alterOAuthGrantSchema.index({ prevRefreshHash: 1 }, { partialFilterExpression: { prevRefreshHash: { $type: "string" } } });
alterOAuthGrantSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const AlterOAuthGrant = (dbName) => conn[dbName].model("AlterOAuthGrant", alterOAuthGrantSchema);
