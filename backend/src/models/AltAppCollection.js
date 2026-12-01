/**
 * 웹앱 화면과 분리된 기록 묶음. 앱은 컬렉션 없이도 동작한다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const fieldSchema = mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, default: "" },
    type: {
      type: String,
      enum: ["string", "number", "boolean", "date", "file", "relation"],
      required: true,
    },
    required: { type: Boolean, default: false },
  },
  { _id: false }
);

const altAppCollectionSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    name: { type: String, required: true },
    label: { type: String, default: "" },
    fields: { type: [fieldSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

altAppCollectionSchema.index({ app: 1, name: 1 }, { unique: true });

export const AltAppCollection = (dbName) =>
  conn[dbName].model("AltAppCollection", altAppCollectionSchema);
