/**
 * 양식 세트를 학교마다 실제로 적용하고, 값을 채운 학생의 출력물 자료(/api/docs/data)에 양식이 읽는 이름이 모두 있는지 본다.
 *   node packs.mjs apply   학기마다 적용한다. 두 번 적용해도 늘지 않는지도 본다
 *   node packs.mjs read    값을 채운 뒤(backend/scripts/seedPackSchools.js fill) 출력 양식의 칸이 비지 않는지 본다
 */
import { PASSWORDS } from "./cast.mjs";
import { PACK_SCHOOLS } from "../../backend/scripts/lib/packSchools.js";

const API = "http://localhost:8080/api";
const login = async (academyId, userId, password) => {
  const res = await fetch(`${API}/users/login/local`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ academyId, userId, password }) });
  const cookie = res.headers.getSetCookie().map((one) => one.split(";")[0]).join("; ");
  return async (method, path, body) => {
    const answer = await fetch(API + path, { method, headers: { "content-type": "application/json", cookie }, body: body && JSON.stringify(body) });
    return { status: answer.status, body: await answer.json().catch(() => null) };
  };
};
const owner = await login("root", "owner1", "Owner123!");
await owner("POST", "/templates/defaults", {});
const admin = await login("demo", "admin1", PASSWORDS.admin1);
let bad = 0;
const must = (name, what, ok, detail = "") => { if (!ok) { bad += 1; console.log(`미달  ${name}: ${what} ${detail}`); } };

const schools = (await admin("GET", "/schools")).body.schools;
const templates = (await admin("GET", "/templates")).body.templates.filter((one) => one.kind === "pack");
for (const spec of PACK_SCHOOLS) {
  const school = schools.find((one) => one.schoolId === spec.schoolId);
  const { seasons } = (await admin("GET", `/seasons?school=${school._id}`)).body;
  if (process.argv[2] === "apply") {
    const pack = templates.find((one) => one.title === spec.pack);
    must(spec.pack, "세트가 보임", !!pack);
    for (const [index, season] of seasons.entries()) {
      const done = await admin("POST", `/templates/${pack._id}/apply`, { school: school._id, season: season._id });
      must(spec.pack, `적용 ${season.term}`, done.status === 200 && done.body.result.complete, JSON.stringify(done.body).slice(0, 250));
      if (index === 0) console.log(`본 것  ${spec.pack}: ${done.body.result?.items.filter((one) => one.status === "done").length}가지 들어감`);
    }
    const again = await admin("POST", `/templates/${pack._id}/apply`, { school: school._id, season: seasons[0]._id });
    must(spec.pack, "다시 적용해도 늘지 않음", again.body.result?.items.every((one) => one.status === "skipped"));
    continue;
  }
  const { registrations } = (await admin("GET", `/registrations?season=${seasons[0]._id}`)).body;
  const kid = registrations.find((one) => one.role === "student");
  const { forms } = (await admin("GET", "/forms?type=print")).body;
  const pack = (await admin("GET", `/templates/${templates.find((one) => one.title === spec.pack)._id}`)).body.template.payload;
  for (const { title } of pack.forms.filter((one) => one.type === "print")) {
    const form = (await admin("GET", `/forms/${forms.find((one) => one.title === title)._id}`)).body.form;
    const got = await admin("GET", `/docs/data?registration=${kid._id}&form=${form._id}`);
    must(title, "자료를 읽음", got.status === 200, JSON.stringify(got.body)?.slice(0, 200));
    const text = JSON.stringify(got.body);
    // 문서 번호와 서명은 발급할 때 채워지므로 뺀다.
    const paths = JSON.stringify(form.data).match(/"location":"[^"]+"/g).map((one) => one.slice(12, -1)).filter((one) => !one.includes("//issue//"));
    const names = new Set(paths.map((one) => one.split("//").pop().replace(/\[(누계)?합산\]$/, "")));
    // 그림 칸(사진)은 시험 값에 넣지 않는다.
    const files = new Set(pack.formArchive.flatMap((one) => one.fields).filter((one) => /file/.test(one.type)).map((one) => one.label));
    const missing = [...names].filter((one) => !text.includes(`"${one}":`) && !files.has(one));
    must(title, "출력 양식이 읽는 이름이 자료에 있음", missing.length === 0, missing.join(", "));
    console.log(`본 것  ${title}: 이름 ${names.size}가지`);
  }
}
console.log(`양식 세트 미달 ${bad}`);
