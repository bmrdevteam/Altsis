/** 가상 학교의 한 해: 기본 보드에 역할마다 사람을 나눠 넣고, 서류가 이어지는 차례대로 낸다. 막힌 곳과 다시 적은 답을 적는다. node year.mjs ids.json [결과.json] */
import fs from "node:fs";
const A="http://localhost:8080/api";const ids=JSON.parse(fs.readFileSync(process.argv[2]));
const PW=u=>u[0]==="s"?"Student1!":u[0]==="p"?"Parent1!":u==="owner1"?"Owner123!":"Teacher1!";
const login=async(u,a="demo")=>{const r=await fetch(A+"/users/login/local",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({academyId:a,userId:u,password:PW(u)})});if(!r.ok)throw Error(u+r.status);const cookie=r.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ");return async(m,p,b)=>{const x=await fetch(A+p,{method:m,headers:{"content-type":"application/json",cookie},body:b&&JSON.stringify(b)});const t=await x.text();let v=t;try{v=JSON.parse(t)}catch{}return{status:x.status,body:v}}};
const P={},U={};for(const u of["admin1","teacher1","teacher2","student1","student2","parent1","parent2"]){U[u]=await login(u);const{user}=(await U[u]("GET","/users/current")).body;P[u]={user:user._id,userId:user.userId,userName:user.userName}}
const owner=await login("owner1","root");await owner("POST","/templates/defaults",{});
const {templates}=(await U.admin1("GET","/templates")).body;const T=(k,t)=>templates.find(x=>x.kind===k&&x.title===t);
const notes=[];const note=(k,w,d)=>{notes.push({k,w,d});console.log(`[${k}] ${w}${d?` — ${d}`:""}`)};
const B={};
const mk=async(name,by,people)=>{const r=await U[by]("POST",`/templates/${T("board",name)._id}/apply`,{school:ids.school});if(r.status!==200)return note("막힘",`보드 만들기 ${name}(${by})`,JSON.stringify(r.body).slice(0,150));const b=r.body.board;B[name]={id:b._id,by,f:{}};
 for(const u of people){const a=await U[by]("POST",`/boards/${b._id}/members/users`,{user:P[u].user,userId:P[u].userId,userName:P[u].userName});if(a.status!==200)note("막힘",`${name}에 ${u} 넣기`,`${a.status} ${JSON.stringify(a.body).slice(0,120)}`)}
 const list=(await U[by]("GET",`/alt-forms?board=${b._id}`)).body.forms||[];for(const f of list){await U[by]("PUT",`/alt-forms/${f._id}`,{isDraft:false});B[name].f[f.title]=f._id}
 console.log("보드",name,"활동",list.length)};
console.log("교사 보드 만들기 허락",(await U.admin1("PUT",`/schools/${ids.school}/boardCreationPermission`,{boardCreationPermission:{teacher:true,student:false}})).status);
await mk("교무 행정 보드","admin1",[]);await mk("학급 운영 보드","teacher1",["student1","student2","parent1","parent2"]);await mk("학부모 소통 보드","teacher1",["parent1","parent2"]);await mk("프로젝트 수업 보드","teacher1",["student1","student2"]);await mk("교과 수업 보드","teacher1",["student1","student2"]);await mk("보건·안전 보드","admin1",["teacher1","teacher2"]);await mk("입학 보드","admin1",["teacher1"]);
// 보드에 담기지 않은 활동은 따로 찾아 넣어야 한다
const loose=new Set();const add=async(board,title)=>{const b=B[board];if(b.f[title])return;loose.add(title);const r=await U[b.by]("POST",`/templates/${T("boardActivity",title)._id}/apply`,{board:b.id});if(r.status!==200)return note("막힘",`${title} 넣기`,JSON.stringify(r.body));b.f[title]=r.body.form._id;await U[b.by]("PUT",`/alt-forms/${r.body.form._id}`,{isDraft:false})};
const pic={originalName:"a.png",key:"demo/forms/a.png",mimeType:"image/png",size:10};let d=3;const day=()=>{let x;do{x=new Date(Date.now()+d*864e5);d++}while([0,6].includes(x.getUTCDay()));return x.toISOString().slice(0,10)};
const LEAD=/교감|교장|행정실장/;let carriedN=0;
const auto=(f,who)=>{switch(f.type){case"text":return"자동";case"textarea":return"자동으로 쓴 글";case"docResponse":{if(!f.validation?.table)return(f.content||"")+"\n\n글";const[h,r]=f.content.split("\n");const n=h.split("|").slice(1,-1).map(x=>x.trim());return[h,r,`| ${n.map(x=>({수량:"2",단가:"1,500","수업 시간":"2","시간당 수당":"40,000"}[x]??(x==="금액"?"":"내용"))).join(" | ")} |`].join("\n")}case"number":return 3;case"scale":case"rating":return 4;case"date":return day();case"multiDate":return[day()];case"time":return"10:00";case"checkbox":return true;case"link":return"https://example.com";case"radio":case"select":return f.options[0];case"multiSelect":return[f.options[0]];case"file":return[pic];case"signature":return{...pic,signedAt:new Date().toISOString()};case"circulation":return{users:[]};case"userSelect":return undefined}};
/** 한 장 내기. a: 이름→답. chain: 앞에서 이미 적은 답(값→어디서) */
const submit=async(who,board,title,a={},{chain,from,label=title}={})=>{
 const id=B[board]?.f[title];if(!id){note("막힘",`${who} ${title}`,"활동이 없음");return null}
 const g=await U[who]("GET",`/alt-forms/${id}`);if(g.status!==200){note("막힘",`${who}가 「${title}」을 열 수 없음`,`${board} ${g.status}`);return null}
 const form=g.body.form;const data={};let given={};
 if(from){const c=(await U[who]("GET",`/alt-sheet-rows/carry?form=${id}`)).body.items?.find(x=>x.row===from);if(c){given=c.data;carriedN+=Object.keys(given).length}else note("이어짐",`${title}: 앞 서류의 답을 가져오지 못함`,who)}
 const shows=f=>{const r=f.displayCondition;if(!r?.enabled)return true;const h=r.conditions.map(c=>c.operator==="isNotEmpty"?!!data[c.fieldId]:c.operator==="notEquals"?String(data[c.fieldId])!==c.value:[data[c.fieldId]].flat().includes(c.value));return r.logic==="or"?h.some(Boolean):h.every(Boolean)};
 for(const f of form.fields){if(f.permission==="owner"||f.type==="content"||f.validation?.calc||!shows(f))continue;
  if(f.type==="aiChat"&&f.required){note("막힘",title,"AI 대화가 필수");return null}
  let v=a[f.label]??given[f._id];
  if(f.type==="userSelect"&&v===undefined){const r=(await U[who]("GET",`/alt-sheet-rows/students?form=${id}`)).body;v=r.mine?.[0]??(await U[who]("GET",`/alt-sheet-rows/students?form=${id}&q=${encodeURIComponent(P.student1.userName)}`)).body.students?.[0];if(!v)note("막힘",`${title}: 학생을 고를 수 없음`,who)}
  if(f.type==="approval")v={steps:f.approvalLine.steps.map(s=>({order:s.order,label:s.label,mode:"pick",approver:P[LEAD.test(s.label)?"admin1":"teacher1"]}))};
  if(f.type==="date"&&/^\d/.test(v||"")===false)v=undefined;
  if(v===undefined&&f.required)v=auto(f,who);if(v!==undefined)data[f._id]=v;
  if(chain&&a[f.label]!==undefined&&given[f._id]===undefined){const t=JSON.stringify(a[f.label]);if(chain.has(t)&&t.length>4)note("다시 적음",`${label} 「${f.label}」`,`「${chain.get(t)}」에 이미 있음`);else chain.set(t,`${label} › ${f.label}`)}}
 const r=await U[who]("POST","/alt-sheet-rows",{form:id,data,...(from?{from}:{})});if(r.status!==200){note("막힘",`${who} ${title} 내기`,`${r.status} ${JSON.stringify(r.body).slice(0,220)}`);return null}
 const row=r.body.row;
 for(const f of form.fields.filter(f=>f.type==="approval"&&f.permission!=="owner"))for(const s of f.approvalLine.steps){const u=LEAD.test(s.label)?"admin1":"teacher1";const x=await U[u]("PUT",`/alt-sheet-rows/${row._id}`,{data:{[f._id]:{status:"approved"}}});if(x.status!==200){note("막힘",`${title} 결재 ${s.label}(${u})`,`${x.status} ${JSON.stringify(x.body).slice(0,120)}`);break}}
 return{row:row._id,form}};
const scene=t=>console.log("\n## "+t);const S={userName:P.student1.userName};
scene("3월 초: 기초 조사와 동의");{const c=new Map();const CT="이보호, 어머니, 010-0000-0000";
 await submit("student1","학급 운영 보드","학생 기초 조사",{"비상 연락처 1(이름, 관계, 전화)":CT,"알레르기나 알아 두어야 할 건강 정보":"땅콩 알레르기"},{chain:c});
 await add("학부모 소통 보드","개인정보 수집·이용 동의서");await submit("parent1","학부모 소통 보드","개인정보 수집·이용 동의서",{"보호자 성명":"이보호"},{chain:c});
 await submit("parent1","학부모 소통 보드","행사·체험학습 참가 동의서",{"보호자 성명":"이보호","비상 연락처":CT,"앓는 병이나 먹는 약":"땅콩 알레르기"},{chain:c});
 await add("학부모 소통 보드","통학 차량 신청");await submit("parent1","학부모 소통 보드","통학 차량 신청",{"정류장에 나오는 어른과 연락처":CT},{chain:c});
 await add("학부모 소통 보드","방과후 강좌 신청");await submit("parent1","학부모 소통 보드","방과후 강좌 신청",{"보호자 연락처":"010-0000-0000"},{chain:c});
 await add("학부모 소통 보드","교육비 지원 신청");await submit("parent1","학부모 소통 보드","교육비 지원 신청",{"연락받을 전화번호":"010-0000-0000"},{chain:c});
 await submit("parent1","학부모 소통 보드","학부모 상담 예약",{"전화번호":"010-0000-0000"},{chain:c});
 await submit("parent1","학부모 소통 보드","투약 의뢰서",{"급할 때 연락처":CT,"알레르기와 주의할 점":"땅콩 알레르기"},{chain:c})}
scene("학생 생활: 결석, 조퇴, 상담, 보건");{const c=new Map();
 await submit("student1","학급 운영 보드","결석 신고서",{"보호자 성명":"이보호","보호자 연락처":"010-0000-0000"},{chain:c});
 const r=await submit("parent1","학급 운영 보드","결석 신고서",{});if(r)note("확인","학부모가 낸 결석 신고서",`학생을 고르는 칸이 ${r.form.fields.some(f=>f.type==="userSelect")?"있음":"없음: 누구의 결석인지 알 수 없음"}`);
 await submit("student1","학급 운영 보드","조퇴·외출 신청",{});
 await submit("student1","학급 운영 보드","상담 신청",{"이야기할 것":"진로가 고민입니다."},{chain:c});await add("학급 운영 보드","상담 기록");await submit("teacher1","학급 운영 보드","상담 기록",{"나눈 이야기":"진로가 고민입니다."},{chain:c});
 const peek=await U.student1("GET",`/alt-forms/${B["학급 운영 보드"].f["상담 기록"]}`);note("확인","학생이 상담 기록을 열면",String(peek.status));
 await submit("teacher1","보건·안전 보드","보건실 방문 기록",{})}
scene("체험학습: 계획 → 답사 → 동의 → 결과");{const c=new Map();const N="2학년 숲 체험",W="달빛 자연 휴양림";
 await submit("teacher2","교무 행정 보드","기안",{"제목":N},{chain:c});for(const t of["체험학습 사전답사 보고","행사 결과 보고"])await add("교무 행정 보드",t);
 await submit("teacher2","교무 행정 보드","체험학습 사전답사 보고",{"체험학습 이름":N,"답사한 곳":W},{chain:c});await submit("teacher2","교무 행정 보드","행사 결과 보고",{"행사 이름":N,"행사한 곳":W},{chain:c});
 const x=await submit("student1","학급 운영 보드","교외체험학습 신청서",{"목적지":"제주","보호자 성명":"이보호"},{chain:c});if(x)await submit("student1","학급 운영 보드","교외체험학습 보고서",{"다녀온 곳":"제주"},{chain:c,from:x.row})}
scene("물품 구입: 견적 → 품의 → 검수 → 정산");{const c=new Map();const N="도서관 의자 12개",V="나무 가구";for(const t of["견적 비교","물품 검수 조서"])await add("교무 행정 보드",t);
 const I="| 품목 | 규격 | 수량 | 단가 | 금액 |\n| --- | --- | --- | --- | --- |\n| 의자 | 청소년용 | 12 | 70,000 |  |";
 await submit("teacher2","교무 행정 보드","견적 비교",{"살 것 또는 맡길 일":N,"고른 업체":V,"고른 금액(원)":840000},{chain:c});
 const r=await submit("teacher2","교무 행정 보드","지출 품의",{"제목":N,"구매처":V,"물품과 금액":I},{chain:c});
 await submit("teacher2","교무 행정 보드","물품 검수 조서",{"검수한 건":N,"납품한 곳":V,"검수한 물품":I},{chain:c});
 if(r)await submit("teacher2","교무 행정 보드","지출 정산",{},{chain:c,from:r.row})}
scene("교직원: 출장, 강사, 시설");{const c=new Map();await submit("teacher2","교무 행정 보드","근무 신청",{"종류":"출장","출장지":"시립 연수원","사유":"질문 수업 연수"},{chain:c});await add("교무 행정 보드","출장·연수 보고");await submit("teacher2","교무 행정 보드","출장·연수 보고",{"출장·연수 이름":"질문 수업 연수","장소와 주관":"시립 연수원"},{chain:c});
 for(const t of["강사 지원서","채용 면접 심사표","강사 수당 청구","수업 나눔 기록","예산 요구서"])await add("교무 행정 보드",t);
 await submit("teacher2","교무 행정 보드","채용 면접 심사표",{"지원 분야":"방과후 기타"},{chain:c});await submit("teacher2","교무 행정 보드","강사 수당 청구",{"수업 이름":"방과후 기타"},{chain:c});
 await submit("teacher2","보건·안전 보드","시설 안전 점검",{"고칠 곳이 있나요":"있어요","자세한 위치":"2층 과학실","고칠 곳과 상태":"서랍 손잡이가 빠짐"},{chain:c});await submit("teacher2","보건·안전 보드","고장 수리 요청",{"장소":"2층 과학실","어떤 상태인가요":"서랍 손잡이가 빠짐"},{chain:c});
 await submit("teacher2","보건·안전 보드","안전사고 보고",{});await submit("teacher2","교무 행정 보드","시설·기자재 예약",{});await submit("teacher2","교무 행정 보드","수업 나눔 기록",{})}
scene("수업: 계획 → 일지 → 제출 → 평가");{const c=new Map();const N="우리 학교 빗물 지도";await add("프로젝트 수업 보드","개인 프로젝트 계획서");await submit("student1","프로젝트 수업 보드","개인 프로젝트 계획서",{"프로젝트 제목":N},{chain:c});await submit("student1","프로젝트 수업 보드","프로젝트 활동 일지",{});await submit("student1","프로젝트 수업 보드","수행평가 제출",{});await submit("student1","프로젝트 수업 보드","교과 활동 자기평가서",{});
 for(const t of["수업 마무리 쪽지","동료 평가"])await add("교과 수업 보드",t);await submit("student1","교과 수업 보드","수업 마무리 쪽지",{});await submit("student1","교과 수업 보드","동료 평가",{});await submit("student1","교과 수업 보드","수업 설문",{});
 for(const t of["동아리 활동 일지","대회·활동 참가 신청","봉사활동 확인","수강 희망 조사","진로·진학 희망 조사"]){await add("학급 운영 보드",t);await submit("student1","학급 운영 보드",t,{})}}
scene("학년 말: 상장, 만족도, 학적, 증명서");{const c=new Map();const r=await submit("teacher2","교무 행정 보드","상장 추천",{"상 이름":"배려상"},{chain:c});if(r)await submit("teacher2","교무 행정 보드","상장",{},{chain:c,from:r.row});
 await add("학부모 소통 보드","학교 교육 만족도 조사");await submit("parent1","학부모 소통 보드","학교 교육 만족도 조사",{});await submit("parent1","학부모 소통 보드","증명서 발급 신청",{});await submit("parent1","학부모 소통 보드","민원·건의",{});
 for(const t of["학적 변동 신청","외박·귀가 신청"]){await add("학급 운영 보드",t);await submit("student1","학급 운영 보드",t,{"종류":"전학"===0?"":undefined})}
 await submit("teacher2","교무 행정 보드","예산 요구서",{})}
// 결재자가 본 할 일
const inB=new Set(templates.filter(x=>x.kind==="board").flatMap(x=>x.title));
console.log("\n## 셈");console.log("보드에 없어 따로 찾아 넣은 활동",loose.size,[...loose].join(", "));console.log("저절로 옮겨진 답",carriedN);const by={};notes.forEach(n=>by[n.k]=(by[n.k]||0)+1);console.log(by);fs.writeFileSync(process.argv[3] ?? "year.json",JSON.stringify({notes,B,loose:[...loose]},null,1));
