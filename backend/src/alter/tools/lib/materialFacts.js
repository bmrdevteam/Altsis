/**
 * 평가 시나리오의 자료. 이 사용자(또는 다른 사람)의 「내 자료」 맨 위에 파일 이름과 찾기용 글만 넣는다.
 * 내용은 S3에 두지 않으므로 목록과 찾기까지만 볼 수 있다.
 */
import mongoose from "mongoose";
import { DriveItem } from "../../../models/index.js";
import { extensionOf, nameKeyOf } from "../../../services/drive/names.js";

export const seedMaterials = async ({ academyId, userId, materials = [] }) => {
  if (!materials.length) return;
  const stranger = new mongoose.Types.ObjectId();
  await DriveItem(academyId).insertMany(
    materials.map(({ name, text = "", owner = "self" }) => {
      const person = owner === "self" ? userId : stranger;
      return {
        spaceType: "user",
        spaceId: person,
        kind: "file",
        rank: 1,
        name,
        nameKey: nameKeyOf(name),
        ext: extensionOf(name),
        size: text.length,
        text,
        indexed: true,
        createdBy: person,
        createdByName: owner === "self" ? "김교사" : "다른 교사",
        modifiedByName: owner === "self" ? "김교사" : "다른 교사",
        modifiedAt: new Date("2026-12-01T03:00:00Z"),
      };
    })
  );
};
