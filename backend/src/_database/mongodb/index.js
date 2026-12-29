import mongoose from "mongoose";
import { root } from "./root.js";
import { Academy } from "../../models/index.js";
import { logger } from "../../log/logger.js";

const getURL = (dbName) => {
  return `${process.env[
    "DB_URL"
  ].trim()}/${dbName}?retryWrites=true&w=majority`;
};

const conn = { root };
let isConnected = false;

if (process.env.NODE_ENV.trim() !== "test") {
  Academy.find({}, (err, academies) => {
    academies.forEach((academy) => {
      if (academy.academyId != "root") {
        conn[academy.academyId] = mongoose.createConnection(
          getURL(academy.dbName)
        );
      }
    });

    logger.info("MongoDB is connected");
    isConnected = true;
  }).select("+dbName");
}

const addConnection = (academy) => {
  conn[academy.academyId] = mongoose.createConnection(getURL(academy.dbName));

  logger.info(
    `Connection is made: [${academy.academyId}(${academy.dbName})]`
  );
};

const deleteConnection = async (academyId) => {
  await conn[academyId].db.dropDatabase();
  delete conn[academyId];

  logger.info(`Connection is removed: [${academyId}]`);
};

/**
 * 아카데미 DB 연결이 있는지 본다. conn은 평범한 객체라 conn["constructor"]처럼
 * 상속된 이름도 참이 되므로, 요청 값으로 고르는 곳은 이 함수를 쓴다.
 */
const hasAcademyConnection = (academyId) =>
  typeof academyId === "string" &&
  Object.prototype.hasOwnProperty.call(conn, academyId);

export {
  conn,
  addConnection,
  deleteConnection,
  isConnected,
  hasAcademyConnection,
};
