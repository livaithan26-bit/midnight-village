'use strict';
/* 미드나이트 빌리지 — 게임 연출
   역할 카드 뒤집기, 단계 전환 배너, 탈락 유령, 임무 반짝임, 승리 화면 */
(function(){
const layer=document.createElement('div');layer.id='fxLayer';document.body.append(layer);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROLE={
  mafia:{name:'마피아',color:'#c4473a',desc:'밤마다 팀과 함께 한 명을 골라요.\n낮에는 들키지 않게 시민인 척!'},
  police:{name:'경찰',color:'#4f86c6',desc:'밤마다 한 명이 마피아인지 조사해요.\n결과는 아침에 나만 볼 수 있어요.'},
  doctor:{name:'의사',color:'#4fa576',desc:'밤마다 한 명을 지켜 줘요.\n나 자신을 지킬 수도 있어요.'},
  citizen:{name:'시민',color:'#d1a54c',desc:'낮에는 건물 임무를 해내고,\n회의에서 마피아를 찾아내요!'}
};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const spriteURL=i=>{try{const c=sprites[i];return c?c.toDataURL():''}catch{return ''}};

/* ---------- 화면 덮개(밤·아침 색) ---------- */
function veil(kind){const v=el('div','fx-veil fx-'+kind);layer.append(v);setTimeout(()=>v.remove(),2000)}

/* ---------- 단계 배너 ---------- */
let bannerTimer;
function banner(title,sub,kind){
  layer.querySelectorAll('.fx-banner').forEach(b=>b.remove());clearTimeout(bannerTimer);
  const b=el('div','fx-banner fx-b-'+kind);b.append(el('div','fx-b-title',title));if(sub)b.append(el('div','fx-b-sub',sub));
  layer.append(b);bannerTimer=setTimeout(()=>b.remove(),3400);
}

/* ---------- 역할 카드 ---------- */
function roleCard(st){
  const r=ROLE[st.role];if(!r)return;
  const wrap=el('div','fx-cardwrap');const card=el('div','fx-card');
  const back=el('div','fx-face fx-back');back.append(el('div','fx-moon'),el('div','fx-back-t','당신의 역할은…'));
  const front=el('div','fx-face fx-front');front.style.setProperty('--rc',r.color);
  const me=st.roster.find(p=>p.id===st.me);const src=me?spriteURL(me.skin):'';
  if(src){const im=new Image();im.src=src;im.className='fx-sprite';im.alt='';front.append(im)}
  front.append(el('div','fx-role',r.name),el('div','fx-desc',r.desc));
  if(st.role==='mafia'){const mates=st.roster.filter(p=>st.team.includes(p.id)&&p.id!==st.me).map(p=>p.name);front.append(el('div','fx-mates',mates.length?'같은 팀: '+mates.join(', '):'혼자인 마피아예요'))}
  const ok=el('button','fx-ok','확인');front.append(ok);
  card.append(back,front);wrap.append(card);layer.append(wrap);
  setTimeout(()=>card.classList.add('flipped'),reduce?50:1100);
  const close=()=>{wrap.classList.add('out');setTimeout(()=>wrap.remove(),400);setTimeout(()=>banner((st.round||1)+'일차 밤','모두 조용히… 능력이 있는 친구는 움직이세요','night'),420)};
  ok.onclick=close;setTimeout(()=>{if(wrap.isConnected)close()},9000);
}

/* ---------- 승리 화면 ---------- */
function endScreen(st){
  const citizensWin=(st.notice||'').includes('시민');
  const box=el('div','fx-end '+(citizensWin?'fx-end-c':'fx-end-m'));
  box.append(el('div','fx-end-t',st.notice||'게임 종료'));
  const maf=st.roster.filter(p=>p.role==='mafia').map(p=>p.name);
  if(maf.length)box.append(el('div','fx-end-s','마피아는 '+maf.join(', ')+'였어요!'));
  const ok=el('button','fx-ok','닫기');ok.onclick=()=>box.remove();box.append(ok);
  layer.append(box);confetti(citizensWin?['#ffd36e','#fff3c4','#7fc8f8','#9be7a0']:['#c4473a','#ff8a7a','#3a3550','#ffd36e']);
}

/* ---------- 지도 위 효과: 유령, 반짝이, 꽃가루 ---------- */
const ghosts=[],sparks=[],confs=[];
const cc=el('canvas','fx-confetti');layer.append(cc);const cx=cc.getContext('2d');
function fitConf(){cc.width=innerWidth;cc.height=innerHeight}fitConf();addEventListener('resize',fitConf);
function confetti(colors){if(reduce)return;for(let i=0;i<160;i++)confs.push({x:Math.random()*innerWidth,y:-20-Math.random()*innerHeight*.5,vx:(Math.random()-.5)*2,vy:2+Math.random()*3,r:Math.random()*6.3,vr:(Math.random()-.5)*.3,s:5+Math.random()*6,c:colors[i%colors.length],life:1})}
function burst(x,y,color,n=26,fast=false){if(reduce)n=Math.min(n,8);for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=(fast?1:1.5)+Math.random()*(fast?1.6:3.2);sparks.push({x,y:y-30,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(fast?.8:2.2),life:fast?.7:1,decay:fast?.12:.022,c:color,s:fast?1.5+Math.random()*1.5:2+Math.random()*3})}}
function star(g,x,y,r){g.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,rr=i%2?r*.38:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.fill()}

window.fxDraw=function(now,dt){
  // 유령: 반투명하게 떠오르며 사라짐
  for(let i=ghosts.length-1;i>=0;i--){const g=ghosts[i],t=(now-g.t0)/2800;if(t>=1){ghosts.splice(i,1);continue}
    const sp=sprites[g.skin];if(!sp)continue;const h=66,w=h*sp.width/sp.height,rise=t*90,wob=Math.sin(now/180)*6*(1-t);
    ctx.save();ctx.globalAlpha=.75*(1-t);ctx.filter='grayscale(1) brightness(1.7) blur(0.4px)';ctx.translate(g.x+wob,g.y-rise);ctx.drawImage(sp,-w/2,-h,w,h);ctx.restore();
    ctx.save();ctx.globalAlpha=.5*(1-t);ctx.fillStyle='#dfe8ff';ctx.beginPath();ctx.ellipse(g.x,g.y,22*(1-t),7*(1-t),0,0,Math.PI*2);ctx.fill();ctx.restore()}
  // 반짝이
  for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.12*dt;p.life-=(p.decay||.022)*dt;if(p.life<=0){sparks.splice(i,1);continue}
    ctx.save();ctx.globalAlpha=p.life;ctx.fillStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=8;star(ctx,p.x,p.y,p.s*1.6);ctx.restore()}
  // 내 캐릭터가 오늘 임무 건물 쪽을 가리키는 은은한 빛줄기
  if(S&&S.phase==='day'&&!S.teacher&&S.task!=null&&!S.used){const b=World.buildings[S.task];const pulse=.5+.5*Math.sin(now/300);
    ctx.save();ctx.globalAlpha=.18+.18*pulse;const gr=ctx.createRadialGradient(b[5],b[6],0,b[5],b[6],70);gr.addColorStop(0,'#fff2b0');gr.addColorStop(1,'rgba(255,242,176,0)');ctx.fillStyle=gr;ctx.fillRect(b[5]-70,b[6]-70,140,140);ctx.restore()}
};
// 꽃가루는 지도 밖 전체 화면에서
(function loop(){requestAnimationFrame(loop);if(!confs.length){if(cc.dataset.on){cx.clearRect(0,0,cc.width,cc.height);delete cc.dataset.on}return}cc.dataset.on=1;cx.clearRect(0,0,cc.width,cc.height);
  for(let i=confs.length-1;i>=0;i--){const c=confs[i];c.x+=c.vx;c.y+=c.vy;c.r+=c.vr;if(c.y>cc.height+20){confs.splice(i,1);continue}cx.save();cx.translate(c.x,c.y);cx.rotate(c.r);cx.fillStyle=c.c;cx.fillRect(-c.s/2,-c.s/4,c.s,c.s/2);cx.restore()}})();

/* ---------- 상태 변화 감지 ---------- */
window.onFx=function(prev,st){
  if(st)st.endAt=st.endsIn?performance.now()+st.endsIn:0;
  if(!st||!prev)return;
  // 탈락: 살아 있던 사람이 쓰러지면 유령
  const before=new Map((prev.roster||[]).map(p=>[p.id,p]));
  for(const p of st.roster||[]){const b=before.get(p.id);if(b&&b.alive&&!p.alive){const pos=positions.get(p.id);if(pos)ghosts.push({x:pos.x,y:pos.y,skin:p.skin,t0:performance.now()})}}
  // 임무·능력 사용
  if(!st.teacher&&!prev.used&&st.used){const pos=positions.get(st.me);if(pos){if(st.phase==='day'){burst(pos.x,pos.y,'#ffd86b');toast('임무 완료! 마을에 힘을 보탰어요.')}else burst(pos.x,pos.y,(ROLE[st.role]||{}).color||'#fff',6,true)}}
  if(!st.teacher){const wasMe=(prev.roster||[]).find(p=>p.id===st.me),nowMe=(st.roster||[]).find(p=>p.id===st.me);if(wasMe&&wasMe.alive&&nowMe&&!nowMe.alive&&st.phase!=='end')setTimeout(()=>banner('유령이 되었어요','탈락한 친구들끼리만 보이는 유령 대화를 쓸 수 있어요.\n살아 있는 친구에게 비밀을 알려 주면 안 돼요!','night'),3600)}
  if(prev.phase===st.phase)return;
  const ph=st.phase;
  if(prev.phase==='lobby'&&ph==='night'){veil('night');if(!st.teacher&&st.role)roleCard(st);else banner((st.round||1)+'일차 밤','역할이 배정되었어요','night');return}
  if(ph==='night'){veil('night');banner((st.round||1)+'일차 밤','모두 조용히… 능력이 있는 친구는 움직이세요','night')}
  else if(ph==='day'){veil('day');banner('아침이 밝았어요',(st.notice||'').replace(/^아침입니다\.\s*/,''),(st.notice||'').includes('탈락')?'dead':'day')}
  else if(ph==='meeting'){banner('광장 회의','모닥불 앞에서 이야기를 나눠요','meeting')}
  else if(ph==='vote'){banner('투표 시간','마을을 떠날 사람에게 한 표!','vote')}
  else if(ph==='result'){banner('투표 결과',(st.notice||'').replace(/^투표 결과:\s*/,''),(st.notice||'').includes('탈락했')?'dead':'meeting')}
  else if(ph==='end'){veil('day');endScreen(st)}
  else if(ph==='lobby'){layer.querySelectorAll('.fx-end,.fx-cardwrap').forEach(e=>e.remove())}
};
/* ---------- 자동 진행 남은 시간 · 투표 진행 · 선생님 버튼 ---------- */
const $id=id=>document.getElementById(id);
const sel=$id('autoSec');if(sel)sel.onchange=()=>{try{send({t:'autoSec',sec:Number(sel.value)})}catch(e){}};
setInterval(()=>{if(typeof S==='undefined'||!S)return;
  const tm=$id('timer'),vp=$id('voteProg');
  const left=S.endAt?Math.max(0,Math.ceil((S.endAt-performance.now())/1000)):0;
  if(tm){tm.hidden=!S.endAt;if(S.endAt){tm.textContent=left>0?'다음 단계까지 '+left+'초':'곧 넘어가요';tm.classList.toggle('urgent',left<=5)}}
  if(vp){const on=S.phase==='vote';vp.hidden=!on;if(on)vp.textContent='투표 '+(S.voteCount||0)+' / '+(S.aliveCount||0)+'명'}
  const ab=$id('autoBtn');if(ab){ab.textContent='자동 진행 '+(S.auto?'켜짐':'꺼짐');ab.classList.toggle('on',!!S.auto)}
  if(sel&&document.activeElement!==sel)sel.value=String(S.autoSec||30);
  const eb=$id('extendBtn');if(eb)eb.disabled=!S.endAt;
},250);

})();
