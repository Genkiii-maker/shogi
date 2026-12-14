/* Search and evaluation engine. */
function moveOrderScore(s,m,ttMove,strategy,cpuSide){
 let v=0;const usi=moveUSI(m);if(ttMove&&usi===ttMove)v+=1000000;
 if(m.prom)v+=95;
 if(m.drop)v-=8;
 else{
  const cap=s.board[m.to[0]][m.to[1]],att=s.board[m.from[0]][m.from[1]];
  if(cap)v+=10000+VALUES[cap.t]*10-VALUES[att.t];
  if(att){const to=s.turn===0?m.to:[8-m.to[0],8-m.to[1]],from=s.turn===0?m.from:[8-m.from[0],8-m.from[1]],file=9-to[1],advance=from[0]-to[0],center=4-Math.abs(4-to[1]);
   if(att.t==='P')v+=10+center*5+Math.max(0,advance)*2;
   if(att.t==='S'||att.t==='G')v+=10+center*4+Math.max(0,advance)*2;
   if((att.t==='R'||att.t==='B')&&(from[0]===1||from[0]===7))v+=6;
   if(att.t==='K'&&to[0]>=6)v+=4;
  }
 }
 if(strategy&&s.turn===cpuSide)v+=strategyBonus(s,m,strategy,[],cpuSide);
 return v;
}
function evaluate(s,strategy='none'){
 let total=0;
 for(let r=0;r<9;r++)for(let c=0;c<9;c++){
  const p=s.board[r][c];if(!p)continue;
  let val=VALUES[p.t];
  if(p.prom)val+=({P:430,L:230,N:210,S:120,B:180,R:180}[p.t]||0);
  const advance=p.owner===0?8-r:r;
  if(p.t==='P'&&!p.prom)val+=advance*4;
  if(['L','N','S','G'].includes(p.t))val+=advance*({L:2,N:2,S:4,G:3}[p.t]);
  const central=4-Math.abs(4-c);
  if(['S','G','P'].includes(p.t))val+=central*({S:5,G:4,P:2}[p.t]);
  if(p.t==='B'||p.t==='R')val+=Math.max(0,4-Math.abs(4-c))*2;
  if(p.t==='K'){
   let guards=0;
   for(let rr=Math.max(0,r-2);rr<=Math.min(8,r+2);rr++)for(let cc=Math.max(0,c-2);cc<=Math.min(8,c+2);cc++){
    const q=s.board[rr][cc];if(q&&q.owner===p.owner&&['G','S'].includes(q.t))guards++;
   }
   val+=guards*16;
  }
  total+=(p.owner===0?1:-1)*val;
 }
 for(let side=0;side<2;side++)for(const [t,n] of Object.entries(s.hands[side]))total+=(side===0?1:-1)*VALUES[t]*n*.94;
 // A small opening preference for coherent development, never enough to override tactics.
 if(strategy&&strategy!=='none'){
  for(let side=0;side<2;side++){
   const sign=side===0?1:-1;
   let rookFile=0;
   for(let r=0;r<9;r++)for(let c=0;c<9;c++){const p=s.board[r][c];if(p&&p.owner===side&&p.t==='R'&&!p.prom){const f=9-(side===0?c:8-c);if(strategy==='shiken'&&f===6)rookFile+=1;if(strategy==='sanken'&&f===7)rookFile+=1;if(strategy==='nakabisha'&&f===5)rookFile+=1;if(strategy==='migi4'&&f===4)rookFile+=1;}}
   total+=sign*rookFile*22;
  }
 }
 // Being in check is a positional liability, but the legal search handles mate separately.
 if(inCheck(s,0))total-=65;if(inCheck(s,1))total+=65;
 return total;
}
function searchBest(s,opts,historyMoves){
 const cpuSide=s.turn,strategy=opts.strategy||'none';
 const maxDepth=Math.max(1,opts.depth||3),beam=Math.max(4,opts.beam||8),rootLimit=Math.max(1,opts.rootLimit||beam);
 const timeMs=Math.max(120,opts.timeMs||700),deadline=performance.now()+timeMs;
 let nodes=0,completed=null,table=new Map(),timedOut=false;
 const MATE=1000000,INF=1100000;
 const checkTime=()=>{if((nodes&127)===0&&performance.now()>deadline)throw 'search-timeout';};
 const sideEval=pos=>(pos.turn===0?1:-1)*evaluate(pos,strategy);
 function qsearch(pos,alpha,beta,ply,qply,knownMoves=null){
  nodes++;checkTime();
  const checked=inCheck(pos,pos.turn);
  let ms=knownMoves||legalMoves(pos);
  if(!ms.length)return -MATE+ply;
  let stand=sideEval(pos);
  if(!checked){if(stand>=beta)return stand;if(stand>alpha)alpha=stand;if(qply>=2)return stand;ms=ms.filter(m=>m.prom||(!m.drop&&pos.board[m.to[0]][m.to[1]]));if(!ms.length)return stand;}
  else if(qply>=4)return stand;
  ms.sort((a,b)=>moveOrderScore(pos,b,null,'none',cpuSide)-moveOrderScore(pos,a,null,'none',cpuSide));
  if(!checked&&ms.length>10)ms=ms.slice(0,10);
  for(const m of ms){const child=applyMove(pos,m);const score=-qsearch(child,-beta,-alpha,ply+1,qply+1);if(score>=beta)return score;if(score>alpha)alpha=score;}
  return alpha;
 }
 function negamax(pos,depth,alpha,beta,ply){
  nodes++;checkTime();
  const alphaOrig=alpha,key=positionKey(pos),entry=table.get(key);
  if(entry&&entry.depth>=depth){if(entry.flag===0)return entry.value;if(entry.flag===1)alpha=Math.max(alpha,entry.value);else if(entry.flag===2)beta=Math.min(beta,entry.value);if(alpha>=beta)return entry.value;}
  const ms=legalMoves(pos),checked=inCheck(pos,pos.turn);
  if(!ms.length)return -MATE+ply;
  if(depth<=0)return qsearch(pos,alpha,beta,ply,0,ms);
  ms.sort((a,b)=>moveOrderScore(pos,b,entry?.best,'none',cpuSide)-moveOrderScore(pos,a,entry?.best,'none',cpuSide));
  const width=depth>=3?Math.max(6,beam-2):beam;
  const list=checked?ms:ms.slice(0,width);
  let best=-INF,bestMove=null;
  for(const m of list){const child=applyMove(pos,m);const score=-negamax(child,depth-1,-beta,-alpha,ply+1);if(score>best){best=score;bestMove=moveUSI(m);}if(score>alpha)alpha=score;if(alpha>=beta)break;}
  const flag=best<=alphaOrig?2:best>=beta?1:0;
  if(table.size>45000)table.clear();
  table.set(key,{depth,value:best,flag,best:bestMove});
  return best;
 }
 // Follow the selected repertoire only while the complete move prefix still matches.
 if(strategy!=='none'&&opts.useBook!==false&&!inCheck(s,s.turn)){
  const cfg=STRATEGIES[strategy],canonical=historyMoves.map(x=>x.canonical);
  if(cfg?.book&&canonical.length<cfg.book.length&&cfg.book.slice(0,canonical.length).every((x,i)=>x===canonical[i])){
   const expected=moveFromUSI(cfg.book[canonical.length],s.turn),matched=expected&&legalMoves(s).find(m=>moveUSI(m)===moveUSI(expected));
   if(matched)return {move:matched,nodes:0,score:null,depth:0,source:'定跡',scores:[{move:matched,score:null}]};
  }
 }
 const all=legalMoves(s);if(!all.length)return {move:null,nodes:0,scores:[]};
 all.sort((a,b)=>moveOrderScore(s,b,null,strategy,cpuSide)-moveOrderScore(s,a,null,strategy,cpuSide));
 const roots=all.slice(0,Math.min(rootLimit,Math.max(1,all.length)));
 let fallback=roots[0],lastBest=fallback,lastScores=[];
 for(let depth=1;depth<=maxDepth;depth++){
  try{
   let alpha=-INF,best=-INF,bestSearch=-INF,bestMove=null,scores=[];
   for(const m of roots){
    const child=applyMove(s,m);const rawValue=-negamax(child,depth-1,-INF,-alpha,1);
    const value=rawValue+strategyBonus(s,m,strategy,historyMoves,cpuSide);
    scores.push({move:m,score:value});if(value>best){best=value;bestMove=m;}if(rawValue>bestSearch)bestSearch=rawValue;if(rawValue>alpha)alpha=rawValue;
   }
   scores.sort((a,b)=>b.score-a.score);lastScores=scores;if(bestMove)lastBest=bestMove;completed={depth,score:best,move:lastBest,scores};
  }catch(e){if(e!=='search-timeout')throw e;timedOut=true;break;}
 }
 return {move:completed?.move||lastBest,nodes,score:completed?.score??null,depth:completed?.depth||0,scores:lastScores,source:'探索',timedOut};
}
