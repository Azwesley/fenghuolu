(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const HEROES = [
    {id:'yun',name:'沈云策',title:'折冲将军',lane:'北境军门',skill:'前五轮每轮首次受击减伤一点。',details:'披甲迎敌 · 守中有攻'},
    {id:'heng',name:'白蘅',title:'青囊游医',lane:'江南药庐',skill:'首次濒危时保留一点体力。',details:'随军行医 · 从容自持'},
    {id:'xun',name:'顾行舟',title:'玄简谋士',lane:'太学旧友',skill:'每回合首张计策多摸一张牌。',details:'运筹帷幄 · 进退由心'},
    {id:'fei',name:'陆绯',title:'轻骑校尉',lane:'赤羽斥候',skill:'射程加一，每回合可出两张「攻」。',details:'追风逐影 · 双刃不歇'},
    {id:'lin',name:'陶临川',title:'赤曜弓手',lane:'西岭飞骑',skill:'每回合首次出「攻」多摸一张牌。',details:'引弓逐日 · 后发先至'}
  ];
  const DEFS = {
    sha:{name:'攻',art:'⚔',suit:'赤 · 长锋',desc:'攻击一名射程内的角色，令其失去一点体力。',cls:'sha'},
    shan:{name:'闪',art:'◉',suit:'青 · 流影',desc:'攻牌来时可选用一张「闪」抵消伤害。',cls:'shan'},
    tao:{name:'疗',art:'✿',suit:'青 · 春枝',desc:'恢复自己一点体力。体力已满时可指定任意受伤角色。',cls:'tao'},
    draw:{name:'观星',art:'✳',suit:'金 · 星盘',desc:'再摸两张牌。每回合可用多次。',cls:'draw'},
    trick:{name:'夺策',art:'⇄',suit:'茶 · 风谋',desc:'从一名持牌角色处随机取走一张手牌。',cls:'trick'},
    wine:{name:'烈酒',art:'◒',suit:'赤 · 燃血',desc:'本回合下一次攻击额外造成一点伤害。',cls:'wine'},
    aoe:{name:'烽火',art:'✹',suit:'赤 · 号令',desc:'对射程内的所有角色各造成一点伤害。',cls:'aoe'},
    weapon:{name:'强弩',art:'╱',suit:'金 · 机括',desc:'装备后攻击距离提升至二，每回合可多出一张「攻」。',cls:'weapon'}
  };
  const ROLES = {
    lord:{name:'君主',badge:'天命',color:'role-lord'},
    loyal:{name:'忠臣',badge:'宗室',color:'role-loyal'},
    rebel:{name:'义军',badge:'星火',color:'role-rebel'},
    shadow:{name:'游离者',badge:'孤影',color:'role-shadow'}
  };
  const DECK_COUNTS = {sha:10,shan:8,tao:5,draw:4,trick:3,wine:2,aoe:3,weapon:2};
  let selectedHero = 0, state = null, selectedCardId = null, toastTimer = 0, turnTimer = 0, logExpanded = false;
  let audio = null, muted = false;

  function icon(id, css = 'portrait') {
    return '<img class="'+css+'" src="assets/hero-'+id+'.svg" alt="'+(HEROES.find(h=>h.id===id)?.name||'无名武将')+'">';
  }
  function rand(max) { return Math.floor(Math.random()*max); }
  function shuffle(a) { for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; }
  let cardSerial=0;
  function makeDeck(){const a=[];for(const [type,n] of Object.entries(DECK_COUNTS))for(let i=0;i<n;i++)a.push({id:'c'+(++cardSerial),type,suit:['♠','♥','♣','♦'][i%4],number:((i*3+rand(12))%13)+1});return shuffle(a);}
  function addLog(msg, cls=''){if(!state)return;state.logs.unshift({msg,cls});state.logs=state.logs.slice(0,45);renderLog();}
  function toast(msg){const box=$('toast');box.textContent=msg;box.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('visible'),1850);}
  function ping(kind='tap'){
    if(muted)return;try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);o.type='sine';o.frequency.value={tap:420,draw:620,attack:165,heal:760,win:880,lose:130}[kind]||420;g.gain.setValueAtTime(.026,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.11);o.start();o.stop(audio.currentTime+.11);}catch{}
  }
  function shuffleCards(pool){return shuffle(pool);}
  function makePlayer(id,hero,role,isHuman=false){
    return {id,hero,role,isHuman,hp:role==='lord'?5:4,max:role==='lord'?5:4,alive:true,hand:[],weapon:false,attackCount:0,drunk:false,shield:0,skillUsed:false,braceUsed:false,firstTrick:false,attackSkillUsed:false,skipDraw:false};
  }
  function startGame(){
    cardSerial=0;const selected=HEROES[selectedHero];$('reaction').classList.add('hidden');
    let bots=[{id:'1',hero:'fei',role:'rebel'},{id:'2',hero:'xun',role:'lord'},{id:'3',hero:'heng',role:'loyal'},{id:'4',hero:'yun',role:'shadow'}];
    const aiHeroes=shuffle(HEROES.filter(h=>h.id!==selected.id).map(h=>h.id));
    bots=shuffle(bots).map((b,i)=>({...b,hero:aiHeroes[i%aiHeroes.length]}));
    // The game's hidden identities are assigned after players sit down. The sovereign is always revealed.
    const seats=[makePlayer(0,selected.id,'rebel',true)];
    bots.forEach((b,i)=>seats.push(makePlayer(i+1,b.hero,b.role)));
    seats.forEach(p=>{p.hand=[];});
    state={players:seats,deck:makeDeck(),discard:[],turn:0,round:0,phase:'intro',logs:[],lastMessage:'鼓声初动，诸军听令。',selection:null,gameOver:false,wineBonus:0,direction:'顺时针'};
    // All seats draw before play. A fresh 37-card deck provides enough turns for a short opening.
    seats.forEach(p=>draw(p,4));
    const hand=seats[0].hand;
    if(!hand.some(c=>c.type==='sha')){
      const other=seats.slice(1).map(p=>p.hand).concat([state.deck]).find(h=>h.some(c=>c.type==='sha'));
      const i=other.findIndex(c=>c.type==='sha');[hand[0],other[i]]=[other[i],hand[0]];
    }
    state.turn=0;startTurn(true);
    $('lobby').classList.add('hidden');$('board').classList.remove('hidden');
    
    addLog('战局铺开。君主的身份已经昭告。','round-chip');
    addLog('你以「'+HEROES[selectedHero].name+'」加入战场，暗持义军身份。');
    if(state.players.find(p=>p.role==='lord')?.hero) addLog('天命之人坐镇中军，四周仍有三位身份待明。');
    updateDisplay();setTimeout(()=>toast('君主已现身 · 其余身份皆待探明'),400);
    ping('draw');
  }
  function draw(player,count){
    for(let i=0;i<count;i++){
      if(!state.deck.length){
        if(!state.discard.length)break;
        state.deck=shuffleCards(state.discard.splice(0));
      }
      const c=state.deck.pop();if(c)player.hand.push(c);
    }
  }
  function startTurn(first=false){
    if(!state||state.gameOver)return;
    let player=state.players[state.turn];
    let guard=0;
    while(!player.alive&&guard++<5){state.turn=(state.turn+1)%5;player=state.players[state.turn];}
    if(!player?.alive)return;
    state.ending=false;player.steps=0;player.attackCount=0;player.firstTrick=false;player.braceUsed=false;player.attackSkillUsed=false;
    state.wineBonus=0;state.selection=null;selectedCardId=null;
    if(player.isHuman){state.round++;if(state.round>10){finish('负','十轮已过，援军抵达，君主守住了大营。');return;}if(!first)addLog('第 '+state.round+' 轮 · 轮到你出谋。','round-chip');}
    if(player.skipDraw){player.skipDraw=false;addLog(playerName(player)+'本轮失去摸牌机会。');}
    else draw(player,2);
    state.lastMessage=player.isHuman?'你的回合 · 可出牌，或结束回合。':playerName(player)+'正在观察战局。';
    updateDisplay();
    if(!player.isHuman)turnTimer=setTimeout(()=>aiTurn(player),330);
  }
  function playerName(p){if(!p)return '无名者';return p.isHuman?'你':HEROES.find(x=>x.id===p.hero).name;}
  function opponentsFor(role){return role==='lord'||role==='loyal'?['rebel','shadow']:['lord','loyal'];}
  function isEnemy(a,b){return opponentsFor(a.role).includes(b.role);}
  function nextPlayer(){if(!state||state.gameOver)return;state.turn=(state.turn+1)%5;startTurn();}
  function attackDistance(a,b){const live=state.players.filter(p=>p.alive),diff=Math.abs(live.indexOf(a)-live.indexOf(b));return Math.min(diff,live.length-diff);}
  function inRange(a,b,skill=false){return a!==b&&b.alive&&attackDistance(a,b)<=weaponRange(a)+(skill?1:0);}
  function weaponRange(p){return p.weapon?2:1;}
  function canHit(a,b,skill=false){return a!==b&&b.alive&&isEnemy(a,b)&&attackDistance(a,b)<=weaponRange(a)+(skill?1:0);}
  function playsPerTurn(p){
    let n=1+(p.weapon?1:0);
    if(p.hero==='fei')n++;
    return n;
  }
  function takeCard(p,id){const i=p.hand.findIndex(c=>c.id===id);return i<0?null:p.hand.splice(i,1)[0];}
  function discard(card){if(card)state.discard.push(card);}
  function isMyTurn(){return state&&!state.gameOver&&!state.ending&&state.players[state.turn].isHuman;}
  function renderHand(){
    const player=state.players[0];$('hand-count').textContent=player.hand.length+' 张';
    const hand=$('hand');hand.innerHTML=player.hand.map((c,i)=>{const d=DEFS[c.type];return '<button class="playing-card '+d.cls+(selectedCardId===c.id?' chosen':'')+(isMyTurn()?'':' inactive')+'" data-card="'+c.id+'" aria-label="'+d.name+'，'+d.desc+'" title="'+d.desc+'" '+(!isMyTurn()?'disabled':'')+'><span class="card-corner">'+c.number+c.suit+'</span><span class="card-art">'+d.art+'</span><span class="card-name">'+d.name+'</span><span class="card-suit">'+d.suit+'</span><span class="card-type">'+d.desc.slice(0,4)+'</span></button>';}).join('');
    hand.querySelectorAll('.playing-card').forEach(btn=>{btn.addEventListener('click',()=>useCard(btn.dataset.card));btn.addEventListener('dblclick',()=>{const c=player.hand.find(x=>x.id===btn.dataset.card);if(c?.type==='sha')useCard(c.id,true);});});
    const n=player.hand.length;if(state.selection==='sha')$('hand-tip').textContent='选中「攻」后，点亮色框的角色即可发起攻击。';else if(state.selection==='trick')$('hand-tip').textContent='选择一名有手牌的角色，夺取一张随机手牌。';else if(state.selection==='aoe')$('hand-tip').textContent='「烽火」会打击所有近处的角色。';else if(n>8)$('hand-tip').textContent='点击手牌施展技能 · 左右滑动查看全部 '+n+' 张牌';else $('hand-tip').textContent='点「攻」再点亮框角色。左右滑动看手牌，点头像看技能。';
  }
  function seatMarkup(p){
    const hero=HEROES.find(h=>h.id===p.hero), role=ROLES[p.role];
    const revealed=p.role==='lord'||!p.alive;
    const tag=revealed?role.name:'未明';
    const tagClass=revealed?role.color:'hidden-role';
    return '<div class="seat-card" data-seat="'+p.id+'" tabindex="'+(p.alive?'0':'-1')+'" role="button" aria-label="'+playerName(p)+(revealed?'，身份 '+role.name:'，身份未公开')+'，体力 '+p.hp+'，手牌 '+p.hand.length+' 张"><span class="target-marker">↗</span>'+icon(p.hero)+'<div class="seat-info"><div class="seat-name">'+hero.name+(p.id===0?' <span style="color:#bfa063;font-size:9px">·我</span>':'')+'</div><div class="seat-title">'+hero.title+' · '+(p.alive?hero.lane:'已退场')+'</div><div class="seat-ident '+tagClass+'">'+tag+'</div><div class="seat-hp" aria-label="体力 '+p.hp+' / '+p.max+'">'+Array.from({length:p.max},(_,i)=>'<i class="hp-pip '+(i<p.hp?'on':'')+'"></i>').join('')+'</div><span class="hand-count-mini">手牌 '+p.hand.length+'</span></div></div>';
  }
  function renderBoard(){
    if(!state)return;
    state.players.forEach(p=>{
      if(p.isHuman)return;const el=$('seat-'+p.id);el.className='seat p'+p.id+(p.alive?'':' dead');
      const isTargetable=isMyTurn()&&p.alive&&(
        state.selection==='sha'?inRange(state.players[0],p,state.players[0].hero==='fei'):
        state.selection==='shan'||state.selection==='trick'?p.hand.length>0:
        state.selection==='aoe'?inRange(state.players[0],p,state.players[0].hero==='fei'):
        state.selection==='tao'&&p.hp<p.max
      );
      if(p.id===state.turn)el.classList.add('is-current');
      if(isTargetable)el.classList.add('targetable');
      if(state.target===p.id)el.classList.add('selected-target');
      el.innerHTML=seatMarkup(p);
      el.onclick=()=>handleTarget(p.id);
      el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();handleTarget(p.id);}};
    });
    const me=state.players[0];$('player-seat').innerHTML='<div class="player-card">'+icon(me.hero)+'<div class="player-details"><div class="seat-name">'+HEROES.find(h=>h.id===me.hero).name+'</div><div class="seat-title">'+HEROES.find(h=>h.id===me.hero).title+'</div><div class="player-role">义军 <span class="rebel-indicator">◆</span></div><div class="seat-hp">'+Array.from({length:me.max},(_,i)=>'<i class="hp-pip '+(i<me.hp?'on':'')+'"></i>').join('')+'</div><div class="hand-count-mini">体力 '+me.hp+' / '+me.max+'</div></div></div>';
    $('deck-count').textContent=state.deck.length;$('discard-count').textContent=state.discard.length;
    $('direction-mark').textContent=state.direction==='顺时针'?'↻':'↺';
    $('chapter-kicker').textContent='赤壁 · 第 '+Math.min(state.round,10)+' / 10 轮';
    $('turn-label').textContent=state.gameOver?'战局已定':state.players[state.turn].isHuman?'轮到你 · 出牌阶段':playerName(state.players[state.turn])+' · 行动中';
    $('battle-notice').textContent=state.lastMessage;
    $('round-count').textContent='第 '+Math.max(state.round,1)+' 轮';
    $('end-turn').disabled=!isMyTurn();renderHand();renderLog();
  }
  function renderLog(){
    if(!state)return;const log=$('battle-log');log.innerHTML=state.logs.slice(0,logExpanded?18:5).map(x=>'<p class="'+(x.cls||'')+'">'+x.msg+'</p>').join('');
  }
  function say(msg){state.lastMessage=msg;updateDisplay();}
  function updateDisplay(){renderBoard();}
  function beforeTurnEnd(){
    if(!isMyTurn())return;selectedCardId=null;state.selection=null;state.target=undefined;
    const player=state.players[0];
    const maxHand=player.hp+2;
    if(player.hand.length>maxHand){
      const excess=player.hand.splice(maxHand);
      excess.forEach(discard);addLog('你将多余的 '+excess.length+' 张手牌收入弃牌堆。');
    }
    state.ending=true;say('你收住阵脚，下一营接续行动。');updateDisplay();nextPlayer();
  }
  function useCard(id,automatic=false){
    if(!isMyTurn())return;const me=state.players[0],c=me.hand.find(x=>x.id===id);if(!c)return;
    if(id===selectedCardId&&!automatic){state.selection=null;selectedCardId=null;updateDisplay();return;}if(c.type==='sha'){
      if(me.attackCount>=playsPerTurn(me)){toast('本回合「攻」已尽 · 装备强弩可再出一张');return;}
      const available=state.players.slice(1).filter(p=>p.alive&&inRange(me,p,me.hero==='fei' ));
      if(!available.length){toast('近处暂时没有可攻击的角色');return;}
      state.selection='sha';selectedCardId=id;state.target=undefined;updateDisplay();
      say('出「攻」 · 选择一名亮框角色。');
      if(automatic)handleTarget(available.sort((a,b)=>a.hp-b.hp)[0].id);
      return;
    }
    if(c.type==='shan'){toast('「闪」留作防守 · 受到攻击时再选择使用');return;}
    if(c.type==='trick'){
      state.selection='trick';selectedCardId=id;state.target=undefined;updateDisplay();say('选择一名持牌角色，夺取一张手牌。');return;
    }
    if(c.type==='aoe'){
      const targets=state.players.slice(1).filter(p=>p.alive&&inRange(me,p,me.hero==='fei' ));
      if(!targets.length){toast('近处没有可及角色，烽火暂时无法传递');return;}
      takeCard(me,id);discard(c);state.selection=null;selectedCardId=null;
      tacticSkill(me);addLog('你点燃烽火，近处敌手逐一应战。');ping('attack');
      (async()=>{for(const p of targets){await resolveDamage(me,p,1,'烽火');if(state.gameOver)break;}settleOutcome();updateDisplay();})();
      return;
    }
    if(c.type==='tao'){
      if(me.hp<me.max){takeCard(me,id);discard(c);heal(me,1,'疗');state.selection=null;selectedCardId=null;say('你使用「疗」恢复了一点体力。');return;}
      const allies=state.players.slice(1).filter(p=>p.alive&&p.hp<p.max);
      if(!allies.length){toast('所有角色体力完好，这张「疗」先留在手里');return;}
      state.selection='tao';selectedCardId=id;updateDisplay();say('选择一位受伤的角色，为其疗伤。');return;
    }
    if(c.type==='draw'){selectedCardId=null;state.selection=null;takeCard(me,id);discard(c);draw(me,2);tacticSkill(me);addLog('你观星辨位，摸取两张牌。');ping('draw');say('星象已明，又得两张手牌。');return;}
    if(c.type==='trick'&&state.selection!=='trick')return;
    if(c.type==='wine'){takeCard(me,id);discard(c);state.wineBonus++;addLog('你饮下一盏烈酒，本回合攻击将更猛烈。','help-hint');ping('tap');state.selection=null;selectedCardId=null;say('气力正盛 · 下次攻击额外造成一点伤害。');return;}
    if(c.type==='weapon'){
      takeCard(me,id);if(me.equipped)discard(me.equipped);me.equipped=c;me.weapon=true;addLog('你装上强弩，射程与连击能力提升。','help-hint');ping('tap');state.selection=null;selectedCardId=null;say('强弩就位 · 可多出一张「攻」且射程提升。');return;
    }
  }
  function handleTarget(id){
    if(!isMyTurn())return;if(!state.selection){toast(HEROES.find(h=>h.id===state.players[id].hero).skill);return;}const me=state.players[0],p=state.players[id],type=state.selection;if(!p||!p.alive)return;
    if(type==='sha'){
      if(!inRange(me,p,me.hero==='fei' )){toast('距离不够，选高亮的邻座角色');return;}
      if(me.attackCount>=playsPerTurn(me)){toast('本回合已无可用攻势');return;}
      const c=takeCard(me,selectedCardId);if(!c){state.selection=null;updateDisplay();return;}
      discard(c);me.attackCount++;const bonus=state.wineBonus;state.wineBonus=0;
      attackSkill(me);
      addLog('你对 '+playerName(p)+' 打出一张「攻」。');ping('attack');
      (async()=>{await resolveDamage(me,p,1+bonus,'攻');if(!state.gameOver){state.selection=null;selectedCardId=null;updateDisplay();}})();
      return;
    }
    if(type==='trick'){
      if(!p.hand.length){toast('请选择一位仍持手牌的角色');return;}
      const c=takeCard(me,selectedCardId);if(!c)return;discard(c);
      const chosen=p.hand.splice(rand(p.hand.length),1)[0];me.hand.push(chosen);
      tacticSkill(me);addLog('你从 '+playerName(p)+' 手中夺得一张牌。');state.selection=null;selectedCardId=null;ping('tap');say('计策得手 · 一张手牌已入你手。');return;
    }
    if(type==='tao'){
      if(p.hp>=p.max){toast('选择一位受伤的角色');return;}
      const c=takeCard(me,selectedCardId);if(!c)return;discard(c);heal(p,1,'疗');state.selection=null;selectedCardId=null;say('你为 '+playerName(p)+' 敷药疗伤。');return;
    }
  }
  function heal(p,n,source){
    const before=p.hp;p.hp=Math.min(p.max,p.hp+n);if(p.hp>before){ping('heal');addLog((p.isHuman?'你':playerName(p))+'借「'+source+'」恢复一点体力。','help-hint');updateDisplay();}else toast('体力已满'); 
  }
  function tacticSkill(player){
    if(player.hero==='xun'&&!player.firstTrick){player.firstTrick=true;draw(player,1);addLog(player.isHuman?'顾行舟施展奇策，额外摸一张牌。':playerName(player)+'再摸到一张牌。','help-hint');}
  }
  function attackSkill(player){
    if(player.hero==='lin'&&!player.attackSkillUsed){player.attackSkillUsed=true;draw(player,1);addLog(player.isHuman?'陶临川使出「逐日」，额外摸一张牌。':playerName(player)+'使出「逐日」，顺势补牌。','help-hint');}
  }
  async function resolveDamage(source,target,n,cause){
    if(!target.alive||state.gameOver)return;
    if(target.hero==='yun'&&!target.braceUsed&&state.round<6){n=Math.max(0,n-1);target.braceUsed=true;addLog((target.isHuman?'你':'沈云策')+'挺盾格挡，化解一点伤害。','help-hint');}
    if(target.shield){const blocked=Math.min(target.shield,n);target.shield-=blocked;n-=blocked;}
    const dodge=target.hand.findIndex(c=>c.type==='shan');
    const dodgeOdds=(target.role==='loyal'||target.role==='lord')?.70:.44;
    const useDodge=dodge>=0&&n>0&&(target.isHuman?await askDodge(source,target,cause):Math.random()<dodgeOdds);
    if(useDodge){
      const actualDodge=target.hand.findIndex(c=>c.type==='shan');
      if(actualDodge<0){applyDamage(source,target,n,cause);return;}
      const c=target.hand.splice(actualDodge,1)[0];discard(c);addLog(playerName(target)+'借「闪」化解了攻势。');state.lastMessage=playerName(target)+'避开了这记攻势。';updateDisplay();return;
    }
    applyDamage(source,target,n,cause);
  }
  function askDodge(source,target,cause){
    return new Promise(resolve=>{
      const layer=$('reaction');$('reaction-title').textContent='使用「闪」躲开攻势？';
      $('reaction-copy').textContent=playerName(source)+'打出「'+cause+'」，你可以消耗一张「闪」避免失去体力。';
      layer.classList.remove('hidden');
      const done=value=>{layer.classList.add('hidden');$('dodge-btn').onclick=null;$('take-hit-btn').onclick=null;resolve(value);};
      $('dodge-btn').onclick=()=>done(true);$('take-hit-btn').onclick=()=>done(false);
    });
  }
  function applyDamage(source,target,n,cause){
    if(n<=0){state.lastMessage=playerName(target)+'稳住阵脚，未受伤。';updateDisplay();return;}
    if(target.hero==='heng'&&!target.skillUsed&&target.hp-n<=0){
      target.skillUsed=true;target.hp=1;addLog((target.isHuman?'你':playerName(target))+'施展「青囊」自救，堪堪保住一命。','help-hint');state.lastMessage='青囊续命 · 白蘅仍留在战局。';ping('heal');updateDisplay();return;
    }
    target.hp=Math.max(0,target.hp-n);
    addLog(playerName(target)+'失去 '+n+' 点体力。');
    ping('attack');
    if(target.hp<=0){target.alive=false;target.hand.splice(0).forEach(discard);if(target.equipped){discard(target.equipped);target.equipped=null;}const role=ROLES[target.role];addLog(playerName(target)+'退场 · 身份揭晓为「'+role.name+'」。','round-chip');}
    state.lastMessage=(target.alive?playerName(target)+'受伤，体力 '+target.hp+'/'+target.max+'。':playerName(target)+'已退场，身份为「'+ROLES[target.role].name+'」。');
    updateDisplay();settleOutcome();
  }
  function settleOutcome(){
    if(!state||state.gameOver)return;
    if(!state.players[0].alive){finish('负','你已退场。生死簿再未记下你的名字，本局至此告终。');return;}
    const dead=state.players.filter(p=>!p.alive);
    const lordDead=dead.some(p=>p.role==='lord'), rebelsAlive=state.players.some(p=>p.alive&&p.role==='rebel'), shadowAlive=state.players.some(p=>p.alive&&p.role==='shadow');
    if(lordDead){finish(state.players[0].alive?'胜':'负',state.players[0].alive?'君主既倒，你仍在场。义军遍举烽火，天下迎来新局。':'君主虽倒，你已先行退场。故人将接过这面旌旗。');return;}
    if(!rebelsAlive&&!shadowAlive){finish(state.players[0].alive?'负':'负',state.players[0].alive?'义军与游离者尽数退场，旧主重掌山河。':'你已退场。宗室保下君主，天命延续。');return;}
    if(state.players.filter(p=>p.alive).length===1){
      const last=state.players.find(p=>p.alive);
      finish(last.id===0?'胜':'负',playerName(last)+'独自留在了战场。烟尘落定，胜者自见。');
    }
  }
  function finish(result,story){
    if(state.gameOver)return;state.gameOver=true;$('roster').textContent=state.players.slice(1).map(p=>playerName(p)+' · '+ROLES[p.role].name).join('　');state.phase='over';clearTimeout(turnTimer);
    $('outcome-title').textContent=result==='胜'?'烽火已燃':'战局落幕';$('outcome-text').textContent=story;
    $('gameover').classList.remove('hidden');$('end-turn').disabled=true;
    state.lastMessage=result==='胜'?'义军得胜 · 鼓角未歇。':'战局已定 · 山河另有主人。';
    addLog(result==='胜'?'本局义军大捷。':'本局已经结束。','round-chip');ping(result==='胜'?'win':'lose');
    renderBoard();
  }
  function aiTurn(me){
    if(!state||state.gameOver||state.players[state.turn]!==me)return;
    if(++me.steps>10){scheduleAi(me,120,true);return;}
    // Wounded allies are worth protecting, especially the known commander.
    const ally=state.players.filter(p=>p.alive&&!isEnemy(me,p)&&p.hp<p.max).sort((a,b)=>a.hp-b.hp)[0];
    const healCard=me.hand.find(c=>c.type==='tao');
    if(healCard&&(me.hp<=me.max-2||(ally&&ally.hp<=ally.max-2))){
      const target=me.hp<=me.max-2?me:ally;
      me.hand.splice(me.hand.indexOf(healCard),1);discard(healCard);heal(target,1,'疗');scheduleAi(me,440);return;
    }
    const drawCard=me.hand.find(c=>c.type==='draw');
    if(drawCard&&me.hand.length<4){me.hand.splice(me.hand.indexOf(drawCard),1);discard(drawCard);draw(me,2);tacticSkill(me);addLog(playerName(me)+'打出「观星」，补充两张手牌。');scheduleAi(me,360);return;}
    const equip=me.hand.find(c=>c.type==='weapon');
    if(equip&&!me.weapon){me.equipped=takeCard(me,equip.id);me.weapon=true;addLog(playerName(me)+'装备了强弩。');updateDisplay();scheduleAi(me,300);return;}
    const candidates=state.players.filter(p=>canHit(me,p,me.hero==='fei' ));
    let targets=candidates;
    if(me.role==='shadow'){
      const lord=state.players.find(p=>p.role==='lord'&&p.alive);
      if(lord&&lord.hp<=2)targets=targets.filter(p=>p.id===lord.id).concat(targets.filter(p=>p.id!==lord.id));
      else targets.sort((a,b)=>a.hp-b.hp);
    }else{
      const lord=state.players.find(p=>p.role==='lord'&&p.alive);
      targets.sort((a,b)=>{
        const ls=(x)=>x.role==='lord'?-5:x.role==='loyal'?-2:x.role==='shadow'?-1:0;
        return ls(a)-ls(b)||(a.hp-b.hp)||((a.id===lord?.id?-2:0)-(b.id===lord?.id?-2:0));
      });
    }
    if(candidates.length&&me.attackCount<playsPerTurn(me)){
      const attack=me.hand.find(c=>c.type==='sha');
      if(attack){
        const wine=me.hand.find(c=>c.type==='wine');
        if(wine&&me.role!=='rebel' ){me.hand.splice(me.hand.indexOf(wine),1);discard(wine);state.wineBonus++;addLog(playerName(me)+'饮下烈酒，气势更盛。');}
        me.hand.splice(me.hand.indexOf(attack),1);discard(attack);me.attackCount++;
        attackSkill(me);
        const target=targets[0];addLog(playerName(me)+'向 '+playerName(target)+' 发起攻势。');state.lastMessage=playerName(me)+'打出了一张「攻」。';updateDisplay();
        setTimeout(()=>{if(!state.gameOver){const bonus=state.wineBonus;state.wineBonus=0;resolveDamage(me,target,1+bonus,'攻').then(()=>scheduleAi(me,460));}},360);return;
      }
    }
    const aoe=me.hand.find(c=>c.type==='aoe'),nearby=state.players.filter(p=>inRange(me,p,me.hero==='fei'));
    if(aoe&&candidates.length>nearby.length/2){me.hand.splice(me.hand.indexOf(aoe),1);discard(aoe);tacticSkill(me);addLog(playerName(me)+'燃起「烽火」，波及近处敌营。');(async()=>{for(const p of nearby){await resolveDamage(me,p,1,'烽火');if(state.gameOver)break;}scheduleAi(me,440);})();return;}
    const steal=me.hand.find(c=>c.type==='trick');const rich=targets.find(p=>p.hand.length>1);
    if(steal&&rich){me.hand.splice(me.hand.indexOf(steal),1);discard(steal);tacticSkill(me);me.hand.push(rich.hand.splice(rand(rich.hand.length),1)[0]);addLog(playerName(me)+'施展夺策，顺走一张手牌。');updateDisplay();scheduleAi(me,360);return;}
    if(me.hand.length>me.hp+2){
      const ids=me.hand.map(c=>c.id);shuffle(ids);const excess=ids.slice(0,me.hand.length-(me.hp+2));excess.forEach(id=>discard(me.hand.splice(me.hand.findIndex(c=>c.id===id),1)[0]));
    }
    scheduleAi(me,230,true);
  }
  function scheduleAi(me,delay,finishTurn=false){turnTimer=setTimeout(()=>{if(!state||state.gameOver||state.players[state.turn]!==me)return;if(finishTurn){addLog(playerName(me)+'整顿旗阵，结束了回合。');nextPlayer();}else aiTurn(me);},delay);}

  function renderLobby(){
    $('hero-choices').innerHTML=HEROES.map((h,i)=>'<button class="hero-choice '+(selectedHero===i?'selected':'')+'" data-hero="'+i+'" aria-pressed="'+(selectedHero===i)+'">'+icon(h.id)+'<span class="hero-name">'+h.name+'</span><span class="hero-title">'+h.title+' · '+h.lane+'</span><div class="hero-skill">'+h.skill+'</div><div class="hero-subtitle">'+h.details+'</div></button>').join('');
    document.querySelectorAll('.hero-choice').forEach(b=>b.onclick=()=>{selectedHero=Number(b.dataset.hero);renderLobby();ping('tap');});
  }
  function bindUI(){
    $('begin-btn').onclick=startGame;
    $('end-turn').onclick=beforeTurnEnd;
    $('help-btn').onclick=()=>$('modal').classList.remove('hidden');
    $('modal-close').onclick=()=>$('modal').classList.add('hidden');
    $('modal').onclick=e=>{if(e.target===$('modal'))$('modal').classList.add('hidden');};
    $('sound-btn').onclick=()=>{muted=!muted;$('sound-btn').textContent=muted?'♪':'◖♪';$('sound-btn').setAttribute('aria-label',muted?'开启音效':'关闭音效');toast(muted?'音效已关闭':'音效已开启');};
    $('share-btn').onclick=async()=>{
      const url='https://azwesley.github.io/fenghuolu/';
      try{await navigator.clipboard.writeText(url);toast('已复制游戏链接，发给朋友即可开局');}
      catch{window.prompt('长按复制游戏链接',url);}
    };
    $('expand-log').onclick=()=>{logExpanded=!logExpanded;renderLog();$('expand-log').textContent=logExpanded?'⌃':'⌄';};
    $('replay-btn').onclick=()=>{state=null;$('gameover').classList.add('hidden');startGame();};
    $('lobby-btn').onclick=()=>{state=null;$('chapter-kicker').textContent='赤壁前夜 · 十轮破营';$('turn-label').textContent='静候入局';$('round-count').textContent='';$('gameover').classList.add('hidden');$('board').classList.add('hidden');$('lobby').classList.remove('hidden');renderLobby();};
    document.addEventListener('keydown',e=>{if(e.key==='Escape')$('modal').classList.add('hidden');if((e.key==='e'||e.key==='E')&&$('lobby').classList.contains('hidden'))beforeTurnEnd();});
  }
  bindUI();renderLobby();
    if('serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
})();
