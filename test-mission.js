// 마피아 특수 미션 테스트: 건물에 다녀온 마피아만 그날 밤 원거리 공격
const {spawn}=require('child_process'),assert=require('assert/strict');
const port=34570,url=`http://127.0.0.1:${port}`,wait=ms=>new Promise(r=>setTimeout(r,ms));
const B=[['병원',450,302],['경찰서',770,260],['발전소',1050,304],['도서관',1100,490],['창고',875,625],['시장',645,615],['통신탑',425,483]];
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),TEACHER_PIN:'test-pin'},stdio:['ignore','pipe','inherit']});
function client(){const w=new WebSocket(url.replace('http','ws'));const c={w,state:null,session:null,errs:[],pos:new Map(),send(o){w.send(JSON.stringify(o))}};
  w.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='state')c.state={...m,roster:m.roster||c.state?.roster||[]};if(m.t==='session')c.session=m;if(m.t==='error')c.errs.push(m.msg);if(m.t==='pos'){for(const id of m.g)c.pos.delete(id);for(const [id,x,y] of m.d)c.pos.set(id,{x,y})}};return c}
async function until(fn,msg,ms=8000){const end=Date.now()+ms;while(Date.now()<end){const v=fn();if(v)return v;await wait(25)}throw Error('timeout: '+msg)}
async function open(){const c=client();await until(()=>c.w.readyState===1,'open');return c}
const ok=m=>console.log('PASS',m);
(async()=>{
  await new Promise(r=>child.stdout.once('data',r));
  const t=await open();t.send({t:'create',pin:'test-pin'});await until(()=>t.session,'teacher');const code=t.session.code;
  const ps=await Promise.all(Array.from({length:12},()=>open()));ps.forEach((p,i)=>p.send({t:'join',code,name:'학생'+i}));
  await until(()=>t.state.roster.length===12,'join');t.send({t:'start'});await until(()=>ps.every(p=>p.state?.role),'roles');
  const maf=ps.filter(p=>p.state.role==='mafia');assert(maf.length>=2,'need 2 mafia');const [A,Bm]=maf;
  t.send({t:'next'});await until(()=>t.state.phase==='day','day');
  assert.equal(A.state.ranged,false);ok('낮 시작: 아직 원거리 능력 없음');
  // A를 자기 미션 건물까지 걷게 함 (선생님 화면의 위치 정보 사용)
  const goal=B[A.state.task];const where=()=>t.pos.get(A.state.me);
  for(let k=0;k<200;k++){const p=where();if(!p){await wait(50);continue}const dx=goal[1]-p.x,dy=goal[2]-p.y;if(Math.hypot(dx,dy)<40)break;A.send({t:'move',x:dx,y:dy});await wait(80)}
  A.send({t:'move',x:0,y:0});await wait(200);
  A.send({t:'action'});await until(()=>A.state.used,'mission done');assert.equal(A.state.ranged,true);ok(`A가 ${goal[0]}에 다녀옴 → 원거리 능력 획득`);
  assert(A.state.private.includes('특수 미션 성공'));assert.equal(Bm.state.ranged,false);ok('같은 팀 B는 능력 없음 (다녀온 사람만)');
  await until(()=>Bm.state.mission===false,'B mission closed');assert(Bm.state.private.includes('특수 미션에 성공'));ok('B에게는 "팀원이 성공했다"는 안내만, 미션은 닫힘');
  const civ=ps.filter(p=>p.state.role==='citizen');assert(civ.every(c=>!('ranged' in c.state)||c.state.ranged===false));ok('시민 화면에는 원거리 정보 없음');
  // 밤으로
  t.send({t:'next'});await until(()=>t.state.phase==='meeting','meeting');t.send({t:'next'});await until(()=>t.state.phase==='vote','vote');
  for(const p of ps)p.send({t:'vote',id:'skip'});await until(()=>t.state.phase==='result','result');
  t.send({t:'next'});await until(()=>t.state.phase==='night','night');
  assert.equal(A.state.ranged,true);assert(A.state.private.includes('멀리 있는 주민'));ok('밤에도 A의 원거리 능력 유지 + 안내 문구');
  // A, B 둘 다에게서 멀리 있는 시민 찾기
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  // 시민 한 명을 광장에서 멀리 걸어가게 함
  const far=civ[0];for(let k=0;k<60;k++){const pc=t.pos.get(far.state.me);if(!pc){await wait(50);continue}const pa=t.pos.get(A.state.me),pb=t.pos.get(Bm.state.me);if(d(pc,pa)>200&&d(pc,pb)>200)break;far.send({t:'move',x:pc.x>768?1:-1,y:0.3});await wait(80)}
  far.send({t:'move',x:0,y:0});await wait(200);
  {const pc=t.pos.get(far.state.me),pa=t.pos.get(A.state.me),pb=t.pos.get(Bm.state.me);assert(d(pc,pa)>150&&d(pc,pb)>150,'not far enough');ok(`목표 시민 거리: A와 ${Math.round(d(pc,pa))}px, B와 ${Math.round(d(pc,pb))}px (공격 가능 거리 105px)`)}
  Bm.errs=[];Bm.send({t:'action',id:far.state.me});await until(()=>Bm.errs.length,'B error');assert(Bm.errs[0].includes('가까이'));ok('B는 멀리 있는 친구를 못 고름');
  A.errs=[];A.send({t:'action',id:far.state.me});await until(()=>A.state.used,'A attack');assert.equal(A.errs.length,0);ok('A는 멀리 있는 친구를 고름');
  t.send({t:'next'});await until(()=>['day','end'].includes(t.state.phase),'dawn');
  assert.equal(t.state.roster.find(q=>q.id===far.state.me).alive,false);ok('아침: '+t.state.notice);
  if(t.state.phase==='day'){assert.equal(A.state.ranged,false);ok('아침이 되면 능력 사라짐');
    assert(maf.every(m=>m.state.mission===false));ok('다음 날에는 마피아 팀 누구에게도 미션이 없음 (한 판에 한 번)');
    const goal2=B[Bm.state.task];const w2=()=>t.pos.get(Bm.state.me);
    for(let k=0;k<200;k++){const p=w2();if(!p){await wait(50);continue}const dx=goal2[1]-p.x,dy=goal2[2]-p.y;if(Math.hypot(dx,dy)<40)break;Bm.send({t:'move',x:dx,y:dy});await wait(80)}
    Bm.send({t:'move',x:0,y:0});await wait(200);Bm.send({t:'action'});await until(()=>Bm.state.used,'B task');assert.equal(Bm.state.ranged,false);ok('B가 건물에 다녀와도 원거리 능력은 안 생김 (평범한 임무로 처리)');}
  console.log('ALL OK');process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)}).finally(()=>child.kill());
