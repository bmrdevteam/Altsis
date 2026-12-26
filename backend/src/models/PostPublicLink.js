/**
 * 홈페이지 글의 공유 링크. 로그인 없이 여는 주소라 글 하나에 하나만 두고, 끄면 지운다(다시 켜면 새 주소).
 * 고치는 화면이 같은 주소를 다시 보여 주므로 비밀 글자를 그대로 둔다. 이 글자로 열리는 것은 그 글의 홈페이지뿐이다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const postPublicLinkSchema = mongoose.Schema(
  {
    post: { type: mongoose.Types.ObjectId, required: true, unique: true },
    secret: { type: String, required: true, unique: true },
    createdBy: { type: mongoose.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

export const PostPublicLink = (dbName) => conn[dbName].model("PostPublicLink", postPublicLinkSchema);
