/** 메모지에 붙인 파일 하나. 파일은 본인의 드라이브에 있고, 메모지는 그 항목을 가리키기만 한다(services/noteFiles.js). */
import mongoose from "mongoose";

/**
 * @prop {ObjectId} item - DriveItem._id
 * @prop {ObjectId|null} folder - 붙일 때 있던 폴더. 메모지를 지울 때 아직 여기 있는 파일만 휴지통에 넣는다
 */
export const noteFileSchema = mongoose.Schema(
  {
    item: { type: mongoose.Types.ObjectId, required: true },
    folder: { type: mongoose.Types.ObjectId, default: null },
  },
  { _id: false }
);
