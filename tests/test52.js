// v54 (Siyy's test of v53, 3 Nov): two fixes.
// 1. "Pin this" on a whole phrase. Siyy: "I've already had 'applaud' in my word bank. I pinned 'I totally applaud you'
//    and it went straight in the word bank as a second entry." The saved entries sent to Claude came only from the
//    phrase's first word ("I"). Now they come from every key word of the fix, the changed words first, small words
//    (I, you, the, to …) skipped; a saved entry counts when any of its own key words matches.
// 2. The Today board. Siyy: "With the '3 patterns' in the notice board, the start and hide for today button go to the
//    second line." On a laptop the buttons now stay on the line (a long count wraps inside its own space), and the board
//    is a little wider (640 px). Phones keep the buttons under the counts, as before.
const {chromium}=require(process.env.PW||'playwright');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const weekKey=t=>{ const d=new Date(t); d.setHours(12,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d.getTime()); };
const MODEL="claude-sonnet-5-5";
const mcHash=t=>{ let h=5381; t=String(t); for(let i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return t.length+"-"+h.toString(36); };
const words=s=>(String(s).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g)||[]).length;
const IT=(label,original,fixed)=>({original,fixed,label,labelAsked:"",real:true,zh:"no",zhWhy:"",why:"Because.",inText:true});
const REC=(at,text,items)=>({kind:"story",at,doneAt:at,test:false,version:"v53",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{},
  mistakes:{v:2,at:at+1000,of:mcHash(text.trim()),line:"writing",words:words(text),version:"v53",asked:MODEL,model:MODEL,tier:"default",items}});
const SEED=(recs,extra)=>{ const db={}, counts={};
  for(const rid in recs){ const r=recs[rid], day=ymd(r.at); db[P+"history/"+day]=db[P+"history/"+day]||{day,part:1,records:{}}; db[P+"history/"+day].records[rid]=r; }
  for(const k in db){ const rs=Object.values(db[k].records), w={writing:0,conversation:0,short:0}; rs.forEach(r=>{ w.writing+=words(r.you); });
    counts[db[k].day]={n:rs.length,t:0,m:rs.length,u:0,w}; }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
const QUIET={[P+"meta/anchors"]:{check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]}};
const W=(id,term,extra)=>({[P+"terms/"+id]:Object.assign({createdAt:NOW-10*D,term,kind:"word",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:""},extra||{})});

/* part 1: a story where "applaud" was the fix */
const TA="Thanks for the demo. I totally clap for you, it was great.";
const rA=REC(DAY(2),TA,[IT("word_choice","I totally clap for you","I totally applaud you")]);
/* part 2: a story of 540+ words with your top 3 patterns, so all three are due */
const FILL=Array.from({length:520},(_,i)=>"w"+i).join(" ");
const T1="We will discuss next plan tomorrow. I have a advice for you. Yesterday I go to office early. I will send report later. Last week we meet the team. We talk at Monday. "+FILL+".";
const R1=REC(DAY(6),T1,[IT("articles","discuss next plan","discuss the next plan"),IT("articles","a advice","some advice"),IT("tense","I go","I went"),
  IT("articles","go to office","go to the office"),IT("tense","we meet","we met"),IT("prepositions","at Monday","on Monday")]);
const TOP3={[P+"meta/patterns"]:{at:NOW-D,check:{v:2,model:MODEL},lines:{writing:{words:words(T1),n:1,top:{label:"articles",per100:0.5}},conversation:{words:0,n:0,top:null},short:{words:0,n:0,top:null}},
  cand:{writing:null,conversation:null,short:null},top3:["articles","tense","prepositions"]},[P+"meta/drills"]:{v:1,pats:{}}};

(async()=>{
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db)=>{ const u='file://'+process.cwd()+'/'+MOCKFILE;
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(d=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); },db||{});
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(800); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const terms=async()=>{ const d=await dbAll(), o={}; for(const k in d) if(k.startsWith(P+"terms/")) o[k.split('/').pop()]=d[k]; return o; };
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const sec=ln=>'#pat-host .patsec[data-line="'+ln+'"]';
  const KA="i totally clap for you → i totally applaud you";
  const row=sec("writing")+' .pat-item[data-key="'+KA+'"]';

  await section("Pin this on a phrase finds the word you saved", async()=>{
    await start(SEED({rA:JSON.parse(JSON.stringify(rA))},Object.assign({},QUIET,W("tApp","applaud"),W("tMean","I mean"),W("tTot","totally"),W("tClap","clap"),W("tKnow","you know"))));
    await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3);
    await p.click(sec("writing")+' .pat-bar[data-label="word_choice"]'); await p.waitForTimeout(200);
    ok("the mistake has Pin this", (await p.textContent(row+' .pat-pin'))==="Pin this");
    const before=Object.keys(await terms()).length;
    await p.click(row+' .pat-pin');
    await until(async()=>(await p.$(row+' .pat-pinmsg')));
    const ask=(await p.evaluate(()=>window.__prompts.filter(s=>s.indexOf("file an expression")>=0)))[0]||"";
    const saved=ask.indexOf("ALREADY SAVED")>=0 ? ask.split("ALREADY SAVED")[1].split("JSON shape")[0] : "";
    const listed=(saved.match(/^\d+\. [^—\n]+ —/gm)||[]).map(s=>s.replace(/^\d+\. /,"").replace(/ —$/,""));
    ok("the request lists the saved \"applaud\", first: the word the fix changed ("+listed.join(" | ")+")", listed[0]==="applaud");
    ok("…then the fix's other key words (\"totally\")", listed.indexOf("totally")===1);
    ok("small words don't pull in other entries (\"I mean\", \"you know\")", listed.indexOf("I mean")<0 && listed.indexOf("you know")<0);
    ok("…and neither does the word you wrote before (\"clap\")", listed.indexOf("clap")<0 && listed.length===2);
    const t=await terms();
    ok("no second entry", Object.keys(t).length===before && !Object.values(t).some(x=>x.source==="mistake"));
    const m=(t.tApp.mistakes||[])[0]||{};
    ok("your old version goes onto the \"applaud\" card", (t.tApp.mistakes||[]).length===1 && m.original==="I totally clap for you" && m.fixed==="I totally applaud you" && m.rid==="rA" && t.tApp.term==="applaud");
    ok("the message says where it went", (await p.textContent(row+' .pat-pinmsg'))==="Already saved as “applaud”: your old version is now on its card.");
    ok("the row now says it's in your word bank", (await p.textContent(row+' .pat-pinned'))==="In your word bank");
  });

  await section("Pin this with nothing related saved: still a new word", async()=>{
    await start(SEED({rA:JSON.parse(JSON.stringify(rA))},Object.assign({},QUIET,W("tMean","I mean"))));
    await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3);
    await p.click(sec("writing")+' .pat-bar[data-label="word_choice"]'); await p.waitForTimeout(200);
    await p.click(row+' .pat-pin');
    const t=await until(async()=>Object.values(await terms()).find(x=>x.source==="mistake"));
    const ask=(await p.evaluate(()=>window.__prompts.filter(s=>s.indexOf("file an expression")>=0)))[0]||"";
    ok("no saved entries are listed (\"I mean\" shares only \"I\")", !!ask && ask.indexOf("ALREADY SAVED")<0);
    ok("a new word is saved with your old version", !!t && t.mistakes.length===1 && t.mistakes[0].original==="I totally clap for you");
  });

  /* part 2: the Today board */
  const due=(n)=>{ const o={}; for(let i=0;i<n;i++) Object.assign(o,W("td"+i,"due"+i,{spot:{at:NOW-30*D,last:"bridge",history:[{at:NOW-30*D,stage:"bridge",right:true}]}})); return o; };
  const fresh=(n)=>{ const o={}; for(let i=0;i<n;i++) Object.assign(o,W("tn"+i,"new"+i)); return o; };
  const boardDb=()=>SEED({R1:JSON.parse(JSON.stringify(R1))},Object.assign({},QUIET,TOP3,due(12),fresh(230)));
  const lineBox=()=>p.evaluate(()=>{ const l=document.querySelector('#spotdue .spotdue'); if(!l) return null;
    const s=l.querySelector('span').getBoundingClientRect(), go=l.querySelector('#spotdue-go').getBoundingClientRect(), hi=l.querySelector('#spotdue-ok').getBoundingClientRect(), bd=document.getElementById('spotdue').getBoundingClientRect();
    return {text:l.querySelector('span').textContent, sTop:s.top, sBottom:s.bottom, goTop:go.top, goBottom:go.bottom, hiTop:hi.top, right:l.getBoundingClientRect().right, goRight:hi.right, board:bd.width, sw:document.documentElement.scrollWidth, vw:window.innerWidth}; });

  await section("The Today board on a laptop: the buttons stay on the line", async()=>{
    await start(boardDb());
    const r=await until(lineBox);
    ok("the line counts the words and the patterns ("+(r&&r.text)+")", !!r && r.text==="Spot it: 12 due again · 230 new · 3 patterns");
    ok("Start sits on the same line as the counts (not under them)", !!r && r.goTop < r.sBottom && r.goBottom > r.sTop);
    ok("…and so does Hide for today", !!r && Math.abs(r.hiTop-r.goTop)<8);
    ok("the buttons stay inside the board", !!r && r.goRight <= r.right+1);
    ok("the board is 640 px wide at most ("+(r&&Math.round(r.board))+")", !!r && r.board<=640.5 && r.board>600);
    await p.setViewportSize({width:700,height:1100}); await p.waitForTimeout(300);
    const r2=await lineBox();
    ok("a narrow laptop window (700 px) too", !!r2 && r2.goTop < r2.sBottom && r2.goBottom > r2.sTop && r2.sw<=r2.vw);
  });

  await section("The Today board on a phone: the buttons go under the counts, as before", async()=>{
    await p.setViewportSize({width:390,height:900}); await p.waitForTimeout(300);
    const r=await lineBox();
    ok("Start is under the counts", !!r && r.goTop >= r.sBottom-1);
    ok("no sideways scrolling ("+(r&&r.sw)+" px)", !!r && r.sw<=390);
    await p.setViewportSize({width:1000,height:1100});
  });

  ok("no page errors ("+errs.slice(0,2).join(" | ")+")", errs.length===0);
  await b.close();
})();
