/**
 * 홈페이지 글의 공유 링크. 로그인 없이 여는 주소라 글 하나에 하나만 두고, 끄면 지운다(다시 켜면 새 주소).
 * 고치는 화면이 같은 주소를 다시 보여 주므로 비밀 글자를 그대로 둔다. 이 글자로 열리는 것은 그 글의 홈페이지뿐이다.
 * 짧은 주소(name·main)와 검색 노출은 켠 링크에 붙는 것이라 여기 함께 두고, 링크를 끄면 함께 사라진다. 규칙은 services/publicAddress.js.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const postPublicLinkSchema = mongoose.Schema(
  {
    post: { type: mongoose.Types.ObjectId, required: true, unique: true },
    secret: { type: String, required: true, unique: true },
    createdBy: { type: mongoose.Types.ObjectId, default: null },
    /** 짧은 주소의 이름: /sites/<academyId>/<name> */
    name: { type: String },
    /** 학원의 대표 홈페이지: /sites/<academyId> */
    main: { type: Boolean },
    /** 검색에 나와도 되는가 */
    searchable: { type: Boolean },
  },
  { timestamps: true }
);

// 이름은 학원 안에서 하나씩, 대표는 하나뿐. 값이 없는 링크끼리는 부딪히지 않는다.
postPublicLinkSchema.index({ name: 1 }, { unique: true, partialFilterExpression: { name: { $type: "string" } } });
postPublicLinkSchema.index({ main: 1 }, { unique: true, partialFilterExpression: { main: true } });

export const PostPublicLink = (dbName) => conn[dbName].model("PostPublicLink", postPublicLinkSchema);
