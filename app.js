/* Main UI and event wiring. */
let state=initialState(),snapshots=[clone(state)],moves=[],selected=null,validSelected=[],flipped=false,pendingPromotion=null,analysisCandidates=[],cpuThinking=false,puzzleActive=false,puzzleFailed=false,puzzleSolved=false;
let yaneuraouBridge=null,cpuJobId=0;
const $=id=>document.getElementById(id);const boardEl=$('board');
initPuzzles();
function setToast(msg,color){$('toast').textContent=msg||'';$('toast').style.color=color||'var(--green)';}
function render(){const reversed=flipped;boardEl.innerHTML='';const legal=selected?validSelected:[];for(let vr=0;vr<9;vr++)for(let vc=0;vc<9;vc++){const r=reversed?8-vr:vr,c=reversed?8-vc:vc,p=state.board[r][c],btn=document.createElement('button');btn.className='sq';btn.type='button';btn.setAttribute('role','gridcell');btn.setAttribute('aria-label',`${9-c}筋${r+1}段 ${p?(p.owner===0?'先手':'後手')+names[p.t]: '空き'}`);if(selected&&selected.kind==='board'&&selected.r===r&&selected.c===c)btn.classList.add('sel');if(state.last&&state.last.to[0]===r&&state.last.to[1]===c)btn.classList.add('last');if(legal.some(m=>m.to[0]===r&&m.to[1]===c))btn.classList.add(p?'capturetarget':'target');if(p){const span=document.createElement('span');span.className='piece '+(p.owner===1?'gote ':'')+(p.prom?'prom':'');span.textContent=p.prom?promotedNames[p.t]:names[p.t];btn.append(span);}btn.addEventListener('click',()=>onSquare(r,c));boardEl.append(btn);}
const top=$('coord-top'),right=$('coord-right');top.innerHTML='';right.innerHTML='';for(let i=0;i<9;i++){const f=document.createElement('span');f.textContent=flipped?i+1:9-i;top.append(f);const rlab=document.createElement('span');rlab.textContent=['一','二','三','四','五','六','七','八','九'][flipped?8-i:i];right.append(rlab);}
renderHand(1,$('gote-hand'));renderHand(0,$('sente-hand'));const res=gameResult(state);if(!$('engine-status').textContent||$('engine-status').textContent==='内蔵探索AI')$('engine-status').textContent='内蔵探索AI';$('status').textContent=res||((state.turn===0?'先手':'後手')+'番'+(inCheck(state,state.turn)?' · 王手':'')+(cpuThinking?' · CPU思考中':''));$('turntag').textContent=`第${Math.floor(state.ply/2)+1}手・${state.ply}手目`; $('result').textContent=res||'対局中';$('ply').textContent=state.ply+'手';$('undo').disabled=state.ply===0||cpuThinking;$('hint').disabled=cpuThinking||!!res;renderLog();renderStrategyNote();}
function renderHand(side,el){el.innerHTML='';const label=document.createElement('span');label.className='handlabel';label.textContent=side===0?'先手持駒':'後手持駒';el.append(label);const order=['R','B','G','S','N','L','P'];for(const t of order){const n=state.hands[side][t]||0;if(!n)continue;const b=document.createElement('button');b.className='handpiece'+(selected&&selected.kind==='hand'&&selected.side===side&&selected.t===t?' selected':'');b.textContent=names[t];const sm=document.createElement('small');sm.textContent=n;b.append(sm);b.disabled=state.turn!==side||gameResult(state)!==''||cpuThinking;b.addEventListener('click',()=>onHand(side,t));el.append(b);}}
function renderLog(){const el=$('log');if(!moves.length){el.innerHTML='<div class="muted small">まだ指し手がありません。</div>';return;}el.innerHTML='';for(let i=0;i<moves.length;i+=2){const row=document.createElement('div');row.className='logrow';const num=document.createElement('span');num.className='num';num.textContent=(i/2+1)+'.';const a=document.createElement('span');a.className='move';a.textContent=moves[i]?.kif||'';const b=document.createElement('span');b.className='move';b.textContent=moves[i+1]?.kif||'';row.append(num,a,b);el.append(row);}}
function renderStrategyNote(){const s=$('strategy').value;const mode=$('mode').value;$('strategy-note').textContent=mode==='local'?'人間同士モードではCPU戦法は使用しないよ。':STRATEGIES[s].name+'：'+STRATEGIES[s].desc;}
function humanCanMove(){return !puzzleFailed&&!puzzleSolved&&($('mode').value==='local'||state.turn===Number($('humanSide').value));}
function onHand(side,t){if(!humanCanMove()||cpuThinking||gameResult(state))return;if(state.turn!==side)return;selected={kind:'hand',side,t};validSelected=legalMoves(state).filter(m=>m.drop===t);render();}
function onSquare(r,c){if(cpuThinking||gameResult(state)||!humanCanMove())return;const p=state.board[r][c];if(selected){const cand=validSelected.filter(m=>m.to[0]===r&&m.to[1]===c);if(cand.length){if(cand.length>1||cand.some(m=>m.prom)&&cand.some(m=>!m.prom)){const yes=cand.find(m=>m.prom),no=cand.find(m=>!m.prom);pendingPromotion={yes,no};$('promotion-text').textContent='成ると駒の動きが強くなるよ。';$('promotion-dialog').classList.remove('hidden');}else commitMove(cand[0]);return;}}
if(p&&p.owner===state.turn){selected={kind:'board',r,c};validSelected=legalMoves(state).filter(m=>m.from&&m.from[0]===r&&m.from[1]===c);render();}else{selected=null;validSelected=[];render();}}
function commitMove(m){const kif=moveText(state,m);const canonical=canonicalUSI(m,state.turn);state.history.push(positionKey(state));state=applyMove(state,m);state.history=state.history;const record={usi:moveUSI(m),canonical,kif,move:m,side:1-state.turn};moves.push(record);snapshots.push(clone(state));selected=null;validSelected=[];pendingPromotion=null;$('promotion-dialog').classList.add('hidden');if(puzzleActive&&moves.length===1){const result=gameResult(state);if(result.startsWith('先手の勝ち')){puzzleSolved=true;setToast('正解！一手詰め成功！','var(--green)');}else{puzzleFailed=true;setToast('この手では詰まないみたい。『待った』で戻して考え直そう。','var(--red)');}}else setToast('');render();if(gameResult(state)){render();return;}if(puzzleActive)return;if($('mode').value==='cpu'&&state.turn!==Number($('humanSide').value))scheduleCPU();}
$('promote-yes').onclick=()=>{if(pendingPromotion)commitMove(pendingPromotion.yes);};$('promote-no').onclick=()=>{if(pendingPromotion)commitMove(pendingPromotion.no);};
function scheduleCPU(){
 if(cpuThinking)return;
 cpuThinking=true;
 const job=++cpuJobId;
 render();

 setTimeout(async()=>{
  if(job!==cpuJobId||$('mode').value!=='cpu'||state.turn===Number($('humanSide').value)){
   if(job===cpuJobId){cpuThinking=false;render();}
   return;
  }

  const searchState=clone(state);
  const searchPly=state.ply;
  const searchMoves=moves.slice();
  const lvl=Number($('level').value);
  const movetime=({1:800,2:1500,3:2500,4:3000})[lvl]||1500;
  let chosen=null;

  try{
   if(!yaneuraouBridge)yaneuraouBridge=new YaneuraOuBridge();
   await yaneuraouBridge.start();
   if(job!==cpuJobId)return;
  const engineMove=await yaneuraouBridge.search(searchState,{movetime});
chosen=engineMove?{move:engineMove}:null; 
  }catch(error){
   if(job!==cpuJobId)return;
   console.warn('やねうら王を使用できなかったため、内蔵AIに切り替えます。',error);
   if(yaneuraouBridge){
    try{yaneuraouBridge.terminate();}catch(_){}
    yaneuraouBridge=null;
   }
  }

  if(job!==cpuJobId)return;
  if(state.ply!==searchPly||$('mode').value!=='cpu'||state.turn===Number($('humanSide').value)){
   cpuThinking=false;
   render();
   return;
  }

  if(!chosen){
   const cfg=({1:{depth:2,beam:5,rootLimit:6,timeMs:280},2:{depth:3,beam:8,rootLimit:8,timeMs:650},3:{depth:4,beam:10,rootLimit:10,timeMs:1100},4:{depth:5,beam:12,rootLimit:12,timeMs:1700}})[lvl]||{depth:3,beam:8,rootLimit:8,timeMs:650};
   cfg.strategy=$('strategy').value;
   chosen=searchBest(searchState,cfg,searchMoves);
   $('engine-status').textContent='内蔵AI（代替）';
  }else{
   $('engine-status').textContent='やねうら王・'+movetime+'ms';
  }

  cpuThinking=false;
  if(chosen&&chosen.move){commitMove(chosen.move);}
  else render();
 },120);
}
$('undo').onclick=()=>{if(cpuThinking||state.ply===0)return;let remove=1;if($('mode').value==='cpu'&&state.turn===Number($('humanSide').value)&&moves.length>=2)remove=2;for(let i=0;i<remove&&moves.length;i++){moves.pop();snapshots.pop();}state=clone(snapshots[snapshots.length-1]);selected=null;validSelected=[];puzzleFailed=false;puzzleSolved=false;setToast('直前の手を戻したよ。');render();};
function resetGame(){
cpuJobId++;
if(yaneuraouBridge)yaneuraouBridge.stop();
state=initialState();
 $('engine-status').textContent='内蔵探索AI';snapshots=[clone(state)];moves=[];selected=null;validSelected=[];analysisCandidates=[];cpuThinking=false;puzzleActive=false;puzzleFailed=false;puzzleSolved=false;setToast('');$('candidates').innerHTML='<div class="muted small">候補手はまだ表示されていません。</div>';$('analysis').innerHTML='<div class="muted small">まだ分析していません。</div>';render();if($('mode').value==='cpu'&&Number($('humanSide').value)===1)scheduleCPU();}
$('restart').onclick=resetGame;$('flip').onclick=()=>{flipped=!flipped;render();};$('mode').onchange=()=>{renderStrategyNote();resetGame();};$('humanSide').onchange=resetGame;$('strategy').onchange=()=>{renderStrategyNote();};$('level').onchange=()=>{};
$('hint').onclick=()=>{const h=searchBest(state,{depth:3,beam:8,rootLimit:1,timeMs:800,strategy:$('strategy').value},moves);if(h.move){const text=moveText(state,h.move);setToast((h.source==='定跡'?'定跡候補：':'候補：')+text+(h.depth?'（深さ'+h.depth+'）':'')+'。', 'var(--blue)');const m=h.move;if(m.from){selected={kind:'board',r:m.from[0],c:m.from[1]};validSelected=legalMoves(state).filter(x=>x.from&&x.from[0]===m.from[0]&&x.from[1]===m.from[1]);render();}else{selected={kind:'hand',side:state.turn,t:m.drop};validSelected=legalMoves(state).filter(x=>x.drop===m.drop);render();}}};
$('show-candidates').onclick=()=>{const h=searchBest(state,{depth:2,beam:7,rootLimit:7,timeMs:1300,strategy:$('strategy').value},moves);const el=$('candidates');el.innerHTML='';if(!h.scores?.length){el.textContent='候補手を計算できなかったよ。';return;}h.scores.slice(0,7).forEach((x,i)=>{const row=document.createElement('div');row.className='logrow';const no=document.createElement('span');no.className='num';no.textContent=(i+1)+'.';const mv=document.createElement('span');mv.className='move';mv.textContent=moveText(state,x.move);const sc=document.createElement('span');sc.className='badge';sc.textContent=x.score===null?'定跡':(x.score>0?'+':'')+Math.round(x.score);row.append(no,mv,sc);el.append(row);});const note=document.createElement('div');note.className='notice small';note.textContent=`探索深さ ${h.depth}・${h.nodes.toLocaleString()}節点。数値は内蔵AIの目安で、外部の公式評価値ではないよ。`;el.append(note);};
$('hide-candidates').onclick=()=>$('candidates').innerHTML='<div class="muted small">候補手は隠しました。</div>';
function findUnansweredCaptures(pos){
 const opp=legalMoves(pos),found=[];
 for(const m of opp){if(m.drop)continue;const target=pos.board[m.to[0]][m.to[1]];if(!target||target.owner===pos.turn)continue;
  const after=applyMove(pos,m),recapture=legalMoves(after).some(r=>r.to[0]===m.to[0]&&r.to[1]===m.to[1]);
  if(!recapture&&VALUES[target.t]>=300)found.push({move:m,target});
 }
 return found;
}
$('analyze').onclick=()=>{
 const el=$('analysis');el.innerHTML='';if(!moves.length){el.textContent='まだ指し手がないよ。まず対局するか、KIFを読み込もう。';return;}
 let capture=[0,0],prom=[0,0],checks=[0,0],warnings=[];let s=initialState();
 for(let i=0;i<moves.length;i++){
  const rec=moves[i],m=rec.move,side=s.turn;
  if(!m){warnings.push(`${i+1}手目：指し手データが不完全。`);break;}
  if(!m.drop&&s.board[m.to[0]][m.to[1]])capture[side]++;
  if(m.prom)prom[side]++;
  const after=applyMove(s,m);if(inCheck(after,after.turn))checks[side]++;
  if(i<moves.length-1){const threats=findUnansweredCaptures(after);if(threats.length){const top=threats.sort((a,b)=>VALUES[b.target.t]-VALUES[a.target.t])[0];warnings.push(`${i+1}手目 ${rec.kif||''} の後：相手に${names[top.target.t]}を取られる可能性。受けや逃げ方も比較したい局面。`);}}
  s=after;
 }
 const summary=document.createElement('div');summary.className='notice small';summary.textContent=`先手：駒取り ${capture[0]}回／成り ${prom[0]}回／王手 ${checks[0]}回。後手：駒取り ${capture[1]}回／成り ${prom[1]}回／王手 ${checks[1]}回。`;el.append(summary);
 const head=document.createElement('div');head.className='small';head.style.marginTop='9px';head.textContent='要確認の局面';el.append(head);
 if(warnings.length){warnings.slice(0,24).forEach(t=>{const d=document.createElement('div');d.className='logrow';d.textContent=t;el.append(d);});if(warnings.length>24){const d=document.createElement('div');d.className='small muted';d.textContent=`ほか ${warnings.length-24} 件`;el.append(d);}}
 else{const d=document.createElement('div');d.className='small muted';d.style.padding='8px 0';d.textContent='単純な駒の取り逃げチェックでは大きな警告は見つからなかったよ。';el.append(d);}
 const caveat=document.createElement('p');caveat.className='small muted';caveat.textContent='※局面の合法手を使った簡易戦術チェック。悪手・好手の断定や、長手数の読みを含む本格的な評価ではありません。';el.append(caveat);
};
function toHalfDigit(ch){return {'０':'0','１':'1','２':'2','３':'3','４':'4','５':'5','６':'6','７':'7','８':'8','９':'9'}[ch]||ch;}
function parseKifMoveText(body,s){
 const head=body.match(/^([１-９1-9])([一二三四五六七八九])/);if(!head)return null;
 const file=Number(toHalfDigit(head[1])),rank='一二三四五六七八九'.indexOf(head[2])+1,to=[rank-1,9-file];
 const src=body.match(/\(([1-9])([1-9])\)/);
 const legal=legalMoves(s);
 if(src){const from=[Number(src[2])-1,9-Number(src[1])],piece=s.board[from[0]]?.[from[1]];if(!piece||piece.owner!==s.turn)return null;
  const wantsProm=!piece.prom&&body.includes('成')&&!body.includes('不成');
  return legal.find(m=>m.from&&m.from[0]===from[0]&&m.from[1]===from[1]&&m.to[0]===to[0]&&m.to[1]===to[1]&&m.prom===wantsProm)||null;
 }
 if(!body.includes('打'))return null;
 const dropNames={'歩':'P','香':'L','桂':'N','銀':'S','金':'G','角':'B','飛':'R'};
 let type=null;for(const [jp,en] of Object.entries(dropNames))if(body.includes(jp+'打')||body.endsWith(jp+'打')){type=en;break;}
 return type?legal.find(m=>m.drop===type&&m.to[0]===to[0]&&m.to[1]===to[1])||null:null;
}
function importKif(text){
 const temp=initialState(),newMoves=[],newSnapshots=[clone(temp)];let seen=0;
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();const mm=line.match(/^(\d+)\s+(.+)$/);if(!mm)continue;
  const body=mm[2].trim();if(body==='投了'||body==='中断'||body==='持将棋')break;
  const m=parseKifMoveText(body,temp);if(!m)throw new Error(`${mm[1]}手目「${body}」を合法手として再現できなかったよ。表記や棋譜の開始局面を確認してね。`);
  const side=temp.turn,kif=moveText(temp,m),canonical=canonicalUSI(m,side);
  temp.history.push(positionKey(temp));const next=applyMove(temp,m);temp.board=next.board;temp.hands=next.hands;temp.turn=next.turn;temp.ply=next.ply;temp.last=next.last;temp.history=next.history;
  newMoves.push({usi:moveUSI(m),canonical,kif,move:m,side});newSnapshots.push(clone(temp));seen++;
 }
 if(!seen)throw new Error('棋譜の指し手を読み取れなかったよ。KIF形式を貼り付けてね。');
 state=clone(temp);moves=newMoves;snapshots=newSnapshots;selected=null;validSelected=[];pendingPromotion=null;puzzleActive=false;puzzleFailed=false;puzzleSolved=false;cpuThinking=false;
 $('mode').value='local';$('import-msg').textContent=`${seen}手を読み込んだよ。最終局面を対局盤に反映したよ。`;render();
}
$('import-kif').onclick=()=>{try{importKif($('kif-import').value);$('analysis').innerHTML='<div class="muted small">棋譜を読み込んだよ。「この対局を簡易分析」を押してね。</div>';document.querySelector('[data-tab="play"]').click();}catch(e){$('import-msg').textContent=e.message;}};
$('clear-kif').onclick=()=>{$('kif-import').value='';$('import-msg').textContent='';};

function downloadFile(name,text){const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
$('copy-kif').onclick=async()=>{try{await navigator.clipboard.writeText(kifString());setToast('棋譜をコピーしたよ。');}catch(e){setToast('コピーできない場合は「KIF保存」を使ってね。','var(--red)');}};$('download-kif').onclick=()=>downloadFile('shogi-lab.kif',kifString());
$('save-local').onclick=()=>{try{localStorage.setItem('shogiLabSave',JSON.stringify({state,moves,snapshots}));$('save-msg').textContent='この端末のブラウザに保存したよ。';}catch(e){$('save-msg').textContent='保存できなかったよ。';}};$('load-local').onclick=()=>{try{const x=JSON.parse(localStorage.getItem('shogiLabSave'));if(!x)throw Error();state=x.state;moves=x.moves;snapshots=x.snapshots;selected=null;validSelected=[];$('save-msg').textContent='保存局面を読み込んだよ。';render();}catch(e){$('save-msg').textContent='保存データが見つからないよ。';}};
const tabs=document.querySelectorAll('[data-tab]');tabs.forEach(t=>t.onclick=()=>{tabs.forEach(x=>x.classList.toggle('active',x===t));document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$('view-'+t.dataset.tab).classList.remove('hidden');});
function buildStudy(){const el=$('strategy-list');el.innerHTML='';for(const [key,s] of Object.entries(STRATEGIES)){const b=document.createElement('button');b.className='strategy'+($('strategy').value===key?' chosen':'');b.innerHTML=`<b>${s.name}</b><p>${s.desc}</p>`;b.onclick=()=>{$('strategy').value=key;renderStrategyNote();buildStudy();const sample=s.book?`<br><br><b>登録している序盤の手順（先手側基準）</b><br>${s.book.map((x,i)=>`${i+1}. ${x}`).join('　')}`:'<br><br>固定の手順より、局面に応じた方針を優先するよ。';$('book-detail').innerHTML=`<b>${s.name}</b><br>${s.desc}${sample}<br><br><span class="muted">対局タブでCPU戦法として選択済み。</span>`;};el.append(b);}if(!$('book-detail').innerHTML)$('book-detail').innerHTML='戦法カードを選ぶと、狙いと登録手順が表示されるよ。';}
buildStudy();
// Validate all stored opening prefixes against the built-in legal move generator.
function validateBooks(){let ok=0,total=0;for(const [key,cfg] of Object.entries(STRATEGIES)){if(!cfg.book)continue;total++;let s=initialState(),valid=true;for(let i=0;i<cfg.book.length;i++){const m=moveFromUSI(cfg.book[i],s.turn),legal=legalMoves(s),found=m&&legal.find(x=>moveUSI(x)===moveUSI(m));if(!found){console.warn('Opening line invalid',key,i,cfg.book[i]);valid=false;break;}s=applyMove(s,found);}if(valid)ok++;}const d=document.createElement('div');d.className='enginehint small';d.textContent=`登録定跡の合法手チェック：${ok}/${total}ライン成功。相手が別の手を指した場合は探索AIに切り替えるよ。`;document.getElementById('view-study').append(d);}
validateBooks();render();if('serviceWorker' in navigator&&location.protocol.startsWith('http')){};
