// 유령 대화 테스트: 탈락자끼리 + 선생님만 보이는지
const {spawn}=require('child_process'),assert=require('assert/strict');
const port=34569,url=`http://127.0.0.1:${port}`,wait=ms=>new Promise(r=>setTimeout(r,ms));
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),TEACHER_PIN:'test-pin'},stdio:['ignore','pipe','inherit']});
function client(){const w=new WebSocket(url.replace('http','ws'));const c={w,state:null,session:null,chat:[],send(o){w.send(JSON.stringify(o))}};
  w.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='state')c.state={...m,roster:m.roster||c.state?.roster||[]};if(m.t==='session')c.session=m;if(m.t==='chat')c.chat=[...m.items];if(m.t==='chatAdd')c.chat.push(m.item)};return c}
async function until(fn,msg,ms=6000){const end=Date.now()+ms;while(Date.now()<end){const v=fn();if(v)return v;await wait(25)}throw Error('timeout: '+msg)}
async function open(){const c=client();await until(()=>c.w.readyState===1,'open');return c}
const ok=m=>console.log('PASS',m);
const me=c=>c.state.roster.find(q=>q.id===c.state.me);
async function voteOut(t,ps,victim){
  t.send({t:'next'});await until(()=>t.state.phase==='meeting','meeting');t.send({t:'next'});await until(()=>t.state.phase==='vote','vote');
  for(const p of ps)if(me(p).alive)p.send({t:'vote',id:p===victim?'skip':victim.state.me});
  await until(()=>['result','end'].includes(t.state.phase),'result');
}
(async()=>{
  await new Promise(r=>child.stdout.once('data',r));
  const t=await open();t.send({t:'create',pin:'test-pin'});await until(()=>t.session,'teacher');const code=t.session.code;
  const ps=await Promise.all(Array.from({length:8},()=>open()));ps.forEach((p,i)=>p.send({t:'join',code,name:'학생'+i}));
  await until(()=>t.state.roster.length===8,'join');t.send({t:'start'});await until(()=>ps.every(p=>p.state?.role),'roles');
  t.send({t:'next'});await until(()=>t.state.phase==='day','day');
  const civ=ps.filter(p=>p.state.role==='citizen');const g1=civ[0],g2=civ[1];
  await voteOut(t,ps,g1);assert.equal(me(g1).alive,false);ok('학생 1명 투표로 탈락');
  // 자유 채팅이 꺼져 있어도 유령은 자유롭게 말할 수 있음
  g1.send({t:'chat',msg:'나 유령 됐어 ㅠㅠ'});
  await until(()=>t.chat.some(m=>m.ghost&&m.msg==='나 유령 됐어 ㅠㅠ'),'teacher sees ghost');ok('선생님 화면에 유령 대화 보임');
  await until(()=>g1.chat.some(m=>m.ghost),'ghost sees own');ok('탈락한 본인에게 보임');
  await wait(300);assert(ps.filter(p=>me(p).alive).every(p=>!p.chat.some(m=>m.ghost)));ok('살아 있는 학생에게는 안 보임');
  // 살아 있는 학생이 자유 채팅을 보내면 (자유 채팅 꺼짐) 막힘
  const alive1=ps.find(p=>me(p).alive);alive1.send({t:'chat',msg:'몰래 말하기'});await wait(400);assert(!t.chat.some(m=>m.msg==='몰래 말하기'));ok('살아 있는 학생은 여전히 정해진 문구만');
  // 다음 판에서 두 번째 탈락자는 앞선 유령 대화를 받아야 함
  if(t.state.phase==='result'){
    t.send({t:'next'});await until(()=>t.state.phase==='night','night');t.send({t:'next'});await until(()=>['day','end'].includes(t.state.phase),'day2');
    if(t.state.phase==='day'&&me(g2).alive){await voteOut(t,ps,g2);
      await until(()=>g2.chat.some(m=>m.ghost&&m.msg==='나 유령 됐어 ㅠㅠ'),'backlog');ok('새로 탈락한 학생은 앞선 유령 대화도 받음');
      g2.send({t:'chat',msg:'나도 왔어'});await until(()=>g1.chat.some(m=>m.msg==='나도 왔어'),'g1 sees g2');ok('유령끼리 서로 대화됨');
      // 재접속해도 유령 대화 유지
      const tok=g2.session.token;g2.w.close();const g2b=await open();g2b.send({t:'resume',code,token:tok});await until(()=>g2b.chat.filter(m=>m.ghost).length>=2,'resume ghost');ok('재접속해도 유령 대화 그대로');
    }
  }
  // 대기실로 가면 유령 대화 초기화
  t.send({t:'lobby'});await until(()=>t.state.phase==='lobby','lobby');await wait(200);assert(!t.chat.some(m=>m.ghost));ok('대기실로 가면 유령 대화 지워짐');
  console.log('ALL OK');process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)}).finally(()=>child.kill());
