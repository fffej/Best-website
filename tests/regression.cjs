// Run with node --test tests/regression.cjs (no dependencies).
const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
function page(index,date="2026-12-30",data=new Map(),blocked=false){
  const map=new Map(),events={},draw=new Proxy({}, {get:(_t,k)=>k==="createRadialGradient"?()=>({addColorStop(){}}):()=>{}});
  function element(){
    return {attrs:{},dataset:{},children:[],events:{},value:"",width:640,height:400,hidden:false,disabled:false,_text:"",
      get textContent(){return this._text;},set textContent(v){this._text=String(v);this.children=[];},
      setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},
      append(...args){this.children.push(...args)},appendChild(e){this.children.push(e);return e},
      addEventListener(k,fn){(this.events[k]??=[]).push(fn)},emit(k,p={}){for(const fn of this.events[k]||[])fn({preventDefault(){},...p})},
      focus(){this.emit("focus")},select(){},click(){this.emit("click")},remove(){},scrollIntoView(){},
      getContext(){return draw},getBoundingClientRect(){return {left:0,top:0,right:640,bottom:400,width:640,height:400}}
    };
  }
  const el=id=>{if(!map.has(id))map.set(id,element());return map.get(id)};
  const loc={hash:"#orbit-v1=9c964a.250",href:"https://example.test/#orbit-v1=9c964a.250"};
  const context={document:{getElementById:el,createElement:element,body:element()},window:{addEventListener(k,fn){events[k]=fn}},Date:class extends Date{constructor(...args){super(...(args.length?args:[date+"T12:00:00Z"]))}},
    localStorage:{getItem(k){if(blocked)throw Error("blocked");return data.get(k)??null},setItem(k,v){if(blocked)throw Error("blocked");data.set(k,v)},removeItem(k){if(blocked)throw Error("blocked");data.delete(k)}},
    matchMedia:()=>({matches:false}),location:loc,history:{replaceState(_s,_t,h){loc.hash=h}},
    navigator:{},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval:()=>1,clearInterval(){},setTimeout(){},console};
  vm.createContext(context);vm.runInContext(scripts[index],context);
  return {el,events,loc,data,context};
}
const journalKey="best-website-circuit-journal-v1";
const grid=p=>p.el("circuit-grid").children;
const board=p=>grid(p).map(b=>b.attrs["aria-pressed"]).join("");
const number=(p,id)=>Number(p.el(id).textContent);
function solve(p,hints=true){
  const sequence=[];
  while(number(p,"circuit-lights")>0){
    p.el("circuit-hint").click();
    const i=grid(p).findIndex(b=>b.dataset.hint==="true");
    assert.ok(i>=0);
    sequence.push(i);grid(p)[i].click();assert.ok(sequence.length<=25);
  }
  return sequence;
}
test("365 UTC dates produce deterministic, nontrivial, solvable puzzles",()=>{
  const boards=new Set();
  for(let day=0;day<365;day++){
    const date=new Date(Date.UTC(2027,0,1+day)).toISOString().slice(0,10);
    const p=page(2,date);const start=board(p);
    assert.equal(start,board(page(2,date)));assert.ok(number(p,"circuit-lights")>=6);
    boards.add(start);grid(p)[day%25].click();solve(p);assert.equal(number(p,"circuit-lights"),0);
    assert.ok(p.el("circuit-hint").disabled);
    p.el("circuit-reset").click();assert.equal(board(p),start);assert.equal(number(p,"circuit-hints"),0);
  }
  assert.ok(boards.size>=360);
});
test("hinted and unassisted best scores stay separate, only solves count, reset keeps journal",()=>{
  const data=new Map(),p=page(2,"2026-12-30",data);
  grid(p)[0].click();assert.equal(data.size,0);p.el("circuit-reset").click();
  const seq=solve(p);assert.equal(number(p,"circuit-hints"),seq.length);
  assert.equal(JSON.parse(data.get(journalKey))["2026-12-30"].hinted,seq.length);
  p.el("circuit-reset").click();seq.forEach(i=>grid(p)[i].click());
  assert.deepEqual(JSON.parse(data.get(journalKey))["2026-12-30"],{hinted:seq.length,unassisted:seq.length});
  p.el("circuit-reset").click();grid(p)[(seq[0]+1)%25].click();grid(p)[(seq[0]+1)%25].click();seq.forEach(i=>grid(p)[i].click());
  assert.equal(JSON.parse(data.get(journalKey))["2026-12-30"].unassisted,seq.length);
  const next=page(2,"2026-12-31",data);
  assert.match(next.el("circuit-best").textContent,/No completed/);
  assert.equal(next.el("circuit-history").children.length,1);solve(next);
  assert.equal(next.el("circuit-history").children.length,2);
  next.el("circuit-forget").click();assert.equal(data.size,0);assert.equal(next.el("circuit-history").children.length,0);
});
test("storage failure falls back to visit-only journal; hints aren't counted twice before a move",()=>{
  const p=page(2,"2026-12-30",new Map(),true);
  p.el("circuit-hint").click();p.el("circuit-hint").click();assert.equal(number(p,"circuit-hints"),1);
  solve(p);assert.match(p.el("circuit-record-note").textContent,/only for this visit/);
  assert.match(p.el("circuit-best").textContent,/with hints/);assert.equal(p.data.size,0);
});
test("corrupted and implausible stored records are not rendered",()=>{
  const data=new Map([[journalKey,JSON.stringify({"2026-12-29":{hinted:-1,unassisted:"<b>"}, "2026-12-28":{unassisted:7}, "2030-01-01":{unassisted:1}})]]);
  const p=page(2,"2026-12-30",data);
  assert.equal(p.el("circuit-history").children.length,1);
  assert.equal(p.el("circuit-history").children[0].children[0].dateTime,"2026-12-28");
});
test("Orbit v1 restores seed and paused exact moment",()=>{
  const p=page(0);assert.equal(p.el("seed").textContent,"#9C964A");assert.equal(p.el("pause").attrs["aria-pressed"],"true");
  assert.equal(vm.runInContext("phase",p.context),.25);
  assert.equal(vm.runInContext("orbitHash(phase)",p.context),"#orbit-v1=9c964a.250");
});
test("Living Grid pulsar period three, zoom pan does not mutate cells",()=>{
  const p=page(1);p.el("life-pattern").value="pulsar";p.el("life-load").click();
  assert.equal(number(p,"life-population"),48);for(const n of [56,72,48]){p.el("life-step").click();assert.equal(number(p,"life-population"),n)}
  p.el("life-zoom").click();p.el("life-pan-left").click();assert.equal(number(p,"life-population"),48);
  p.el("life-clear").click();p.el("life-closeup").emit("keydown",{key:" "});
  assert.equal(number(p,"life-population"),1);p.el("life-pan-right").click();assert.equal(number(p,"life-population"),1);
});


test("Edge of Chaos presets, range input, and approximate period readout",()=>{
  const p=page(3);
  assert.equal(p.el("chaos-value").textContent,"3.500");
  assert.match(p.el("chaos-result").textContent,/every 4 steps/);
  for(const [id,label,pattern] of [["chaos-stable","2.800",/settles to one/],["chaos-two","3.200",/every 2 steps/],["chaos-four","3.500",/every 4 steps/],["chaos-wild","3.900",/No repeating pattern/]]){
    p.el(id).click();assert.equal(p.el("chaos-value").textContent,label);
    assert.match(p.el("chaos-result").textContent,pattern);
    assert.equal(p.el(id).attrs["aria-pressed"],"true");
    assert.equal(["chaos-stable","chaos-two","chaos-four","chaos-wild"].filter(k=>p.el(k).attrs["aria-pressed"]==="true").length,1);
    assert.match(p.el("chaos-map").attrs["aria-label"],new RegExp(label));
  }
  p.el("chaos-rate").value="3.831";p.el("chaos-rate").emit("input");
  assert.equal(p.el("chaos-value").textContent,"3.831");
  assert.match(p.el("chaos-result").textContent,/every 3 steps/);
  p.el("chaos-rate").value="99";p.el("chaos-rate").emit("input");assert.equal(p.el("chaos-value").textContent,"4.000");
  p.el("chaos-rate").value="invalid";p.el("chaos-rate").emit("input");assert.equal(p.el("chaos-value").textContent,"3.500");
  assert.equal(p.loc.hash,"#orbit-v1=9c964a.250");
});


test("Exhibit anchors preserve the garden, puzzle and legacy snapshot on history round-trip",()=>{
  const ids=["orbit-garden","living-grid","daily-circuit","edge-of-chaos","route-race"];
  for(const id of ids){assert.match(html,new RegExp('href="#'+id+'"'));assert.match(html,new RegExp('id="'+id+'" tabindex="-1"'));}
  const p=page(0), snapshot=vm.runInContext("orbitHash(phase)",p.context);
  for(const id of ids){p.loc.hash="#"+id;p.events.hashchange();assert.equal(p.el("seed").textContent,"#9C964A");assert.equal(vm.runInContext("phase",p.context),.25);}
  let returned=0;p.el("orbit-garden").scrollIntoView=()=>returned++;
  p.loc.hash=snapshot;p.events.hashchange();assert.equal(returned,1);assert.equal(p.el("pause").attrs["aria-pressed"],"true");assert.equal(vm.runInContext("phase",p.context),.25);
  const c=page(2);grid(c)[0].click();const changed=board(c);c.loc.hash="#living-grid";c.loc.hash="#daily-circuit";assert.equal(board(c),changed);assert.equal(number(c,"circuit-moves"),1);
  const nav=page(4);const positions=[-500,-100,200,600,800];ids.forEach((id,i)=>nav.el(id).getBoundingClientRect=()=>({top:positions[i]}));nav.el("exhibit-nav").getBoundingClientRect=()=>({bottom:64});nav.el("daily-record").getBoundingClientRect=()=>({top:900});
  // Re-run in a fresh lexical scope, using the actual mocked element positions.
  vm.runInContext(scripts[4],nav.context);
  assert.equal(nav.el("nav-life").attrs["aria-current"],"location");
  assert.equal(nav.el("nav-orbit").attrs["aria-current"],"false");
  assert.equal(nav.el("nav-circuit").attrs["aria-current"],"false");
  nav.context.window.innerHeight=936;vm.runInContext(scripts[4],nav.context);
  assert.equal(nav.el("nav-circuit").attrs["aria-current"],"location");
});

const routeGrid=p=>p.el("route-bfs-grid").children;
const routeWalls=p=>routeGrid(p).map(c=>c.attrs["aria-pressed"]==="true");
function shortest(walls){
  const queue=[[0,0]],seen=new Set([0]);
  while(queue.length){
    const [i,d]=queue.shift();
    if(i===35)return d;
    for(const j of [i%6<5?i+1:-1,i%6>0?i-1:-1,i<30?i+6:-1,i>=6?i-6:-1]){
      if(j>=0&&!walls[j]&&!seen.has(j)){seen.add(j);queue.push([j,d+1]);}
    }
  }
  return null;
}
function finishRace(p){
  let steps=0;while(!p.el("route-step").disabled){p.el("route-step").click();assert.ok(++steps<=36)}
  const length=shortest(routeWalls(p));
  for(const id of ["bfs","astar"]){
    const len=p.el("route-"+id+"-length").textContent;
    assert.equal(len,length===null?"None":String(length));
    const cells=p.el("route-"+id+"-grid").children;
    if(length!==null)assert.equal(cells.filter(c=>c.dataset.path==="true").length,length+1);
    assert.ok(number(p,"route-"+id+"-expanded")<=36);
  }
  return length;
}
test("route race: 100 reproducible mazes, both searches match independent shortest path",()=>{
  const p=page(5),q=page(5);
  assert.equal(routeGrid(p).length,36);
  for(let i=0;i<100;i++){
    assert.deepEqual(routeWalls(p),routeWalls(q));
    assert.ok(finishRace(p)!==null);
    const walls=routeWalls(p);
    p.el("route-reset").click();assert.deepEqual(routeWalls(p),walls);
    assert.equal(number(p,"route-bfs-expanded"),0);
    p.el("route-new").click();q.el("route-new").click();
  }
});
test("route race: wall edits, protected endpoints, unreachable maze, keyboard and run/pause",()=>{
  const p=page(5);p.el("route-clear").click();assert.ok(routeWalls(p).every(w=>!w));
  assert.equal(finishRace(p),10);
  assert.ok(number(p,"route-astar-expanded")<number(p,"route-bfs-expanded"));
  const g=routeGrid(p);g[0].click();g[35].click();assert.ok(routeWalls(p).every(w=>!w));
  g[34].click();g[29].click();
  assert.equal(number(p,"route-bfs-expanded"),0);
  assert.equal(finishRace(p),null);assert.match(p.el("route-result").textContent,/No route exists/);
  g[29].click();assert.equal(finishRace(p),10);
  p.el("route-reset").click();g[0].focus();g[0].emit("keydown",{key:"ArrowRight"});assert.equal(g[1].tabIndex,0);
  p.el("route-run").click();assert.equal(p.el("route-run").attrs["aria-pressed"],"true");assert.equal(number(p,"route-bfs-expanded"),1);
  p.el("route-run").click();assert.equal(p.el("route-run").attrs["aria-pressed"],"false");assert.equal(finishRace(p),10);
  assert.equal(p.loc.hash,"#orbit-v1=9c964a.250");
});
