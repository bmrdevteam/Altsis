/** 보드 템플릿을 교사가 적용하고, 학부모·학생을 넣어 낼 수 있는지와 회원이 아닌 사람에게 닫혀 있는지 본다. */
import { PASSWORDS } from "./cast.mjs";

const API = "http://localhost:8080/api";
const login = async (academyId, userId, password) => {
  const res = await fetch(`${API}/users/login/local`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ academyId, userId, password }) });
  const cookie = res.headers.getSetCookie().map((one) => one.split(";")[0]).join("; ");
  return async (method, path, body) => {
    const answer = await fetch(API + path, { method, headers: { "content-type": "application/json", cookie }, body: body && JSON.stringify(body) });
    return { status: answer.status, body: await answer.json().catch(() => null) };
  };
};
const school = process.argv[2];
const owner = await login("root", "owner1", "Owner123!");
await owner("POST", "/templates/defaults", {});
const as = Object.fromEntries(await Promise.all(["admin1", "parent1", "parent2", "student2"].map(async (id) => [id, await login("demo", id, PASSWORDS[id])])));
const parent = (await as.parent1("GET", "/users/current")).body.user;
let bad = 0;
const must = (title, name, ok, detail) => { if (!ok) { bad += 1; console.log(`미달  ${title}: ${name} ${detail ?? ""}`); } };
const { templates } = (await as.admin1("GET", "/templates")).body;
for (const { _id, title } of templates.filter((one) => one.kind === "board")) {
  const whole = (await as.admin1("GET", `/templates/${_id}`)).body.template.payload;
  const made = await as.admin1("POST", `/templates/${_id}/apply`, { school });
  must(title, "적용", made.status === 200, JSON.stringify(made.body)?.slice(0, 200));
  if (made.status !== 200) continue;
  const board = made.body.board._id;
  const forms = (await as.admin1("GET", `/alt-forms?board=${board}`)).body.forms;
  must(title, "활동이 모두 들어옴", whole.activities.every((one) => forms.some((form) => form.title === one.title)) && forms.length === whole.activities.length, `${forms.length}/${whole.activities.length}`);
  must(title, "모두 비공개로 시작", forms.every((one) => one.isDraft));
  for (const form of forms) await as.admin1("PUT", `/alt-forms/${form._id}`, { isDraft: false });
  const invited = await as.admin1("POST", `/boards/${board}/members/users`, { user: parent._id, userId: parent.userId, userName: parent.userName });
  must(title, "사람 넣기", invited.status === 200, JSON.stringify(invited.body)?.slice(0, 120));
  const inside = await as.parent1("GET", `/alt-forms?board=${board}`);
  must(title, "넣은 사람은 봄", inside.body?.forms?.length > 0, `${inside.status}`);
  const outside = await as.parent2("GET", `/alt-forms?board=${board}`);
  must(title, "넣지 않은 사람은 못 봄", !(outside.body?.forms?.length > 0), `${outside.status}`);
  console.log(`본 것  ${title}: 활동 ${forms.length}`);
}
console.log(`보드 미달 ${bad}`);
