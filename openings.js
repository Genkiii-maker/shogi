/* Strategy definitions and opening preferences. */
const STRATEGIES={
 none:{name:'総合型',desc:'駒の働き・玉の安全・駒得のバランスを重視。相手の形に合わせて柔軟に指す。'},
 bogin:{name:'棒銀',desc:'飛車先の歩を伸ばし、銀を3七〜2六方面へ進める居飛車急戦。歩と銀を連動させ、駒組みを省略しすぎない。',book:['7g7f','7g7f','2g2f','2g2f','3g3f','2f2e','3i4h','3i3h','2f2e','2e2d','4h3g']},
 shiken:{name:'四間飛車',desc:'飛車を6筋へ振る振り飛車。まず歩・銀を動かして形を整え、早すぎる飛車振りを避けてから6筋の攻めを狙う。',book:['7g7f','7g7f','7i7h','2g2f','6g6f','6i7h','2h6h']},
 sanken:{name:'三間飛車',desc:'飛車を7筋へ振る振り飛車。7筋の歩や銀を整え、飛車・角・銀の連携で攻める。',book:['7g7f','7g7f','2h7h']},
 nakabisha:{name:'中飛車',desc:'飛車を5筋へ振り、中央から主導権を狙う振り飛車。',book:['5g5f','7g7f','2h5h']},
 yagura:{name:'矢倉',desc:'金銀を連携させて玉を矢倉囲いに収め、中央〜左辺でじっくり戦う居飛車。',book:['7g7f','2g2f','6i7h','7g7f','6g6f','6i7h','7i6h','3i4h']},
 kakugawari:{name:'角換わり志向',desc:'角道を開け、角交換を含む展開を目指す。角の働きと手得を重視。',book:['7g7f','7g7f','8h2b+','7i8h']},
 gangi:{name:'雁木',desc:'左右の金銀を連携させる雁木囲いを目指す。急戦にも持久戦にも対応しやすい形。',book:['7g7f','7g7f','6i7h','2g2f','6g6f','6i7h','7i6h','3i4h']},
 migi4:{name:'右四間飛車',desc:'4筋の歩と飛車・角の連携から攻めを狙う急戦志向。局面に応じて駒組みを調整。',book:['7g7f','7g7f','2h4h','2h4h']},
 fujii:{name:'藤井システム風・急戦',desc:'相手の振り飛車の囲いを見ながら、玉を囲いすぎず早い仕掛けを狙う方針。名称は練習用の方針ラベルで、公式定跡を完全再現するものではない。'}
};
function strategyBonus(s,m,strategy,moveHistory,cpuSide){
 if(!strategy||strategy==='none'||s.turn!==cpuSide)return 0;
 const cfg=STRATEGIES[strategy];
 // Exact, legal opening-book moves are handled before search. These are only gentle fallback preferences.
 const piece=m.drop?null:s.board[m.from[0]][m.from[1]];
 const raw=m.to,to=s.turn===0?raw:[8-raw[0],8-raw[1]];
 const file=9-to[1],rank=to[0]+1;
 const from=m.from?(s.turn===0?m.from:[8-m.from[0],8-m.from[1]]):null;
 const fromFile=from?9-from[1]:0;
 let v=0;
 if(strategy==='shiken'){
   if(piece?.t==='P'&&file===7&&rank<=6)v+=28;
   if(piece?.t==='S'&&file===7&&rank<=8)v+=42;
   if(piece?.t==='R'&&file===6&&s.ply>=4)v+=125;
 }
 if(strategy==='sanken'){
   if(piece?.t==='P'&&file===7&&rank<=6)v+=28;
   if(piece?.t==='S'&&file===7&&rank<=8)v+=35;
   if(piece?.t==='R'&&file===7&&s.ply>=4)v+=125;
 }
 if(strategy==='nakabisha'){
   if(piece?.t==='P'&&file===5&&rank<=6)v+=38;
   if(piece?.t==='R'&&file===5&&s.ply>=2)v+=130;
 }
 if(strategy==='migi4'){
   if(piece?.t==='P'&&file===4&&rank<=6)v+=35;
   if(piece?.t==='R'&&file===4&&s.ply>=4)v+=125;
 }
 if(strategy==='bogin'){
   if(piece?.t==='P'&&file===2&&rank<=6)v+=42;
   if(piece?.t==='S'&&((file===3&&rank<=8)||(file===2&&rank<=7)))v+=85;
   if(piece?.t==='S'&&fromFile===4&&file===3)v+=30;
 }
 if(strategy==='yagura'||strategy==='gangi'){
   if(piece&&['G','S'].includes(piece.t)&&rank>=7&&file>=6)v+=48;
   if(piece?.t==='P'&&[6,7].includes(file)&&rank<=6)v+=20;
 }
 if(strategy==='fujii'&&piece?.t==='P'&&[3,4,5].includes(file)&&rank<=6)v+=28;
 if(strategy==='kakugawari'&&piece?.t==='B'&&s.ply<8)v+=20;
 return v;
}
