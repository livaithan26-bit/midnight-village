// 자동 진행 · 투표 자동 마감 테스트
const {spawn}=require('child_process'),assert=require('assert/strict');
const port=34568,url=`http://127.0.0.1:${port}`,wait=ms=>new Promise(r=>setTimeout(r,ms));
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),TEACHER_PIN:'test-pin'},stdio:['ignore','pipe','inherit']});
const clients=[];
function client(){const w=new WebSocket(url.replace('http','ws'));const c={w,state:null,session:null,errors:[],send(o){w.send(JSON.stringify(o))}};clients.push(c);
  w.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='state')c.state={...m,roster:m.roster||c.state?.roster||[]};if(m.t==='session')c.session=m;if(m.t==='error')c.errors.push(m)};return c}
async function until(fn,msg,ms=8000){const end=Date.now()+ms;while(Date.now()<end){const v=fn();if(v)return v;await wait(25)}throw Error('timeout: '+msg)}
async function open(){const c=client();await until(()=>c.w.readyState===1,'open');return c}
const ok=m=>console.log('PASS',m);
(async()=>{
  await new Promise(r=>child.stdout.once('data',r));
  const t=await open();t.send({t:'create',pin:'test-pin'});await until(()=>t.session,'teacher');const code=t.session.code;
  const ps=await Promise.all(Array.from({length:8},()=>open()));ps.forEach((p,i)=>p.send({t:'join',code,name:'학생'+i}));
  await until(()=>t.state.roster.length===8,'join');
  // 1) 자동 진행 꺼진 상태: 남은 시간 없음
  t.send({t:'start'});await until(()=>t.state.phase==='night','night');
  assert.equal(t.state.auto,false);assert.equal(t.state.endsIn,0);ok('자동 진행 꺼짐 → 타이머 없음');
  // 2) 20초로 켜기
  t.send({t:'autoSec',sec:20});await until(()=>t.state.autoSec===20,'sec');
  t.send({t:'auto'});await until(()=>t.state.auto&&t.state.endsIn>0,'auto on');
  assert(t.state.endsIn<=20000&&t.state.endsIn>18000);assert(ps.every(p=>p.state.endsIn>0));ok(`자동 진행 켜짐 → 모두에게 남은 시간 전송 (${Math.round(t.state.endsIn/1000)}초)`);
  // 3) 학생 화면에서 보낸 명령은 무시
  ps[0].send({t:'auto'});await wait(300);assert.equal(t.state.auto,true);ok('학생은 자동 진행을 바꿀 수 없음');
  // 4) +30초
  const before=t.state.endsIn;t.send({t:'extend'});await until(()=>t.state.endsIn>before+25000,'extend');ok('+30초 연장');
  // 5) 짧게 다시: 20초로 재설정 후 실제로 자동으로 넘어가는지
  t.send({t:'autoSec',sec:20});await until(()=>t.state.endsIn<=20000,'reset');
  const t0=Date.now();await until(()=>t.state.phase==='day','auto → day',25000);
  const took=(Date.now()-t0)/1000;assert(took>17&&took<23,'took '+took);ok(`밤 → 낮 자동 전환 (${took.toFixed(1)}초)`);
  assert(t.state.endsIn>18000);ok('새 단계에서 타이머 다시 시작');
  // 6) 투표 자동 마감: 회의 → 투표는 선생님이 넘기고, 모두 투표하면 1.5초 뒤 결과
  t.send({t:'next'});await until(()=>t.state.phase==='meeting','meeting');t.send({t:'next'});await until(()=>t.state.phase==='vote','vote');
  const alive=ps.filter(p=>p.state.roster.find(q=>q.id===p.state.me)?.alive);
  const victim=alive.find(p=>p.state.role!=='mafia'&&p.state.role!=='police');
  for(const p of alive){if(p===victim)p.send({t:'vote',id:'skip'});else p.send({t:'vote',id:victim.state.me})}
  await until(()=>t.state.voteCount===alive.length&&t.state.aliveCount===alive.length,'all voted');ok(`투표 진행 표시 ${t.state.voteCount}/${t.state.aliveCount}`);
  const v0=Date.now();await until(()=>['result','end'].includes(t.state.phase),'auto result',5000);
  ok(`전원 투표 → ${((Date.now()-v0)/1000).toFixed(1)}초 뒤 자동 결과: ${t.state.notice}`);
  // 7) 오프라인 학생은 기다리지 않음: 다음 판 투표에서 1명 연결 끊고 나머지만 투표
  if(t.state.phase==='result'){
    t.send({t:'auto'});await until(()=>!t.state.auto&&t.state.endsIn===0,'auto off');ok('자동 진행 끄면 타이머 멈춤');
    t.send({t:'next'});await until(()=>t.state.phase==='night','night2');t.send({t:'next'});await until(()=>t.state.phase==='day','day2');
    t.send({t:'next'});await until(()=>t.state.phase==='meeting','m2');t.send({t:'next'});await until(()=>t.state.phase==='vote','v2');
    const al=ps.filter(p=>p.w.readyState===1&&p.state.roster.find(q=>q.id===p.state.me)?.alive);const gone=al.pop();gone.w.close();
    await until(()=>t.state.aliveCount===al.length,'offline counted');
    for(const p of al)p.send({t:'vote',id:'skip'});
    await until(()=>['result','end'].includes(t.state.phase),'auto result w/ offline',5000);ok(`연결 끊긴 학생 빼고 ${al.length}명 투표 완료 → 자동 결과`);
  }
  console.log('ALL OK');process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)}).finally(()=>child.kill());
