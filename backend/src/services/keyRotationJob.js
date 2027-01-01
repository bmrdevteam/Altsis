/** 보안 키 옮기기(keyRotation.js)를 이 서버의 DB와 Redis에 잇는다. 옛 키가 놓여 있지 않으면 아무 일도 하지 않는다. */
import { randomUUID } from "crypto";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { client } from "../_database/redis/index.js";
import { Academy, Archive, ArchiveHistory, Attendance, DocIssue, Enrollment, KeptEvaluation } from "../models/index.js";
import { hasOldKeys } from "../utils/encryptedFields.js";
import { createKeyRotation } from "./keyRotation.js";

const ENCRYPTED_MODELS = { Enrollment, KeptEvaluation, Attendance, Archive, ArchiveHistory, DocIssue };

/** 꺼진 학원의 글도 옮긴다. 남겨 두면 옛 키를 지운 뒤 그 학원을 다시 켤 때 읽지 못한다. */
const listPlaces = async () => {
  const academies = await Academy.find({}).select("academyId").lean();
  const missing = academies.filter(({ academyId }) => !hasAcademyConnection(academyId));
  if (missing.length) throw new Error(`연결되지 않은 학원이 있어 시작하지 않습니다: ${missing.map(({ academyId }) => academyId).join(", ")}`);
  return academies.flatMap(({ academyId }) =>
    Object.entries(ENCRYPTED_MODELS).map(([name, modelOf]) => ({ name: `${academyId}/${name}`, model: modelOf(academyId) }))
  );
};

/** 같은 DB를 쓰는 서버가 여럿이어도 한 서버만 옮긴다. 그 서버가 멈추면 2분 뒤 다른 서버가 잇는다. */
const ME = randomUUID();
const LOCK_KEY = "key-rotation";
const HOLD = `local owner = redis.call("get", KEYS[1])
if owner and owner ~= ARGV[1] then return 0 end
redis.call("set", KEYS[1], ARGV[1], "EX", 120)
return 1`;
const claim = async () => (await client.v4.eval(HOLD, { keys: [LOCK_KEY], arguments: [ME] })) === 1;

const rotation = createKeyRotation({ listPlaces, claim });

export const kickKeyRotation = () => {
  if (hasOldKeys()) void rotation.tick();
};
