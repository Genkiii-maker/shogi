/* Tsumeshogi puzzle data and controls. */
let currentPuzzle=0;
function makeMatePuzzle(which=0){
 const s=initialState(),kcol=[4,3,5][which%3];s.board=Array.from({length:9},()=>Array(9).fill(null));s.hands=[{G:1},{}];s.turn=0;s.ply=0;s.history=[];s.last=null;
 s.board[0][kcol]={t:'K',owner:1,prom:false};
 s.board[0][kcol-1]={t:'L',owner:1,prom:false};s.board[0][kcol+1]={t:'L',owner:1,prom:false};
 s.board[1][kcol-1]={t:'P',owner:1,prom:false};s.board[1][kcol+1]={t:'P',owner:1,prom:false};
 s.board[2][kcol+1]={t:'B',owner:0,prom:false};s.board[8][0]={t:'K',owner:0,prom:false};
 const wins=legalMoves(s).filter(m=>gameResult(applyMove(s,m)).startsWith('先手の勝ち'));
 if(!wins.length)throw new Error('詰将棋データの検証に失敗しました。');
 return s;
}
function loadMatePuzzle(which=currentPuzzle){
 currentPuzzle=(which+3)%3;state=makeMatePuzzle(currentPuzzle);snapshots=[clone(state)];moves=[];puzzleActive=true;puzzleFailed=false;puzzleSolved=false;selected=null;validSelected=[];cpuThinking=false;$('mode').value='local';$('humanSide').value='0';flipped=false;
 $('puzzle-title').textContent=`問題 00${currentPuzzle+1} · 金打ちの一手詰め`;$('puzzle-desc').textContent=`先手番。持ち駒の金を使って、後手玉を一手で詰ませよう。配置が少しずつ違う3問を収録。`;
 setToast(`問題00${currentPuzzle+1}：先手の一手詰め。金を打つ場所を考えよう。`,'var(--blue)');$('puzzle-message').textContent='先手番。持ち駒の金を使って一手で詰ませよう。';document.querySelector('[data-tab="play"]').click();render();
}
function initPuzzles(){
 $('next-puzzle').onclick=()=>loadMatePuzzle(currentPuzzle+1);
 $('load-puzzle').onclick=loadMatePuzzle;$('reset-puzzle').onclick=loadMatePuzzle;
}
