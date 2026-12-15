// v50 (plan of 2 Nov, Siyy's "Go"): Patterns gets three things. ① "Words practised": one bar per line (writing,
// conversation, short answers), the goal is 2,000 words, added up from the counts in meta/history (counts from before
// v50 get their words once, on the first visit to Patterns). ② Your older practices: one tap checks every practice the
// mistake check can still take, newest first, one at a time; it carries on by itself on later visits on this device and
// stops after two failures in a row. ③ A time row: Last 2,000 words (as before), Last 7 days, Last 30 days, All, and Pick
// dates; it changes only the three sections, never the bars, the town line or the drift check.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const APP=process.argv[3]||'../app/scene-and-say.html';
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const weekKey=t=>{ const d=new Date(t); d.setHours(12,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d.getTime()); };
const MODEL="claude-sonnet-5-5", AI="o-cmucbrk78086b-1790060435970";   /* one of the four AI-written texts (PAT_SKIP) */
const mcHash=t=>{ let h=5381; t=String(t); for(let i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return t.length+"-"+h.toString(36); };
const words=s=>(String(s).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g)||[]).length;
const TXT=(n,tag)=>[tag+"a",tag+"b",tag+"c"].concat(Array.from({length:Math.max(0,n-3)},(_,i)=>"w"+i)).join(" ")+".";
const IT=(label,original)=>({original,fixed:original+" (fixed)",label,labelAsked:"",real:true,zh:"no",zhWhy:"",why:"Because.",inText:true});
/* a checked story (the current check), and practices with no check yet, as the one-time copy left them (before:true) */
const REC=(at,text,items)=>({kind:"story",at,doneAt:at,test:false,version:"v49",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{},
  mistakes:{v:2,at:at+1000,of:mcHash(text.trim()),line:"writing",words:words(text),version:"v49",asked:MODEL,model:MODEL,tier:"default",items:items||[IT("tense","x")]}});
const OLD=(at,text,extra)=>Object.assign({kind:"story",at,doneAt:at,test:false,version:"",tier:"",before:true,from:{kind:"card",id:"c1",n:1},task:{mode:"story",title:"An old scene"},you:text,claude:{}},extra||{});
const CHAT=(at,lines)=>OLD(at,lines.join("\n"),{kind:"chat",task:{mode:"roleplay",title:"A chat"}});
const CMP=(at,replies)=>OLD(at,"",{kind:"compare",task:{situations:replies.map((_,i)=>({text:"Situation "+(i+1)})),words:["a","b"]},you:replies});
const SPOT=(at,reply)=>OLD(at,reply,{kind:"spot",task:{word:"stall",meaning:"stop"}});
const LINE={story:"writing",task:"writing",chat:"conversation",spot:"short",compare:"short"};
const plainOf=r=>Array.isArray(r.you) ? r.you.join(" ") : String(r.you||"");
/* history documents and their counts. v50 counts carry u and w, as the app writes them; old:true = counts from v49 (n, t, m only) */
const SEED=(byDay,extra,old)=>{ const db={}, counts={};
  for(const day in byDay){ db[P+"history/"+day]={day,part:1,records:byDay[day]};
    const ids=Object.keys(byDay[day]), rs=ids.map(k=>byDay[day][k]), w={writing:0,conversation:0,short:0};
    const can=(k,r)=>!r.test && k!==AI && LINE[r.kind] && words(plainOf(r))>0;
    ids.forEach(k=>{ const r=byDay[day][k]; if(can(k,r)) w[LINE[r.kind]]+=words(plainOf(r)); });
    counts[day]={n:rs.filter(r=>!r.test).length,t:rs.filter(r=>r.test).length,m:rs.filter(r=>!r.test&&r.mistakes).length};
    if(!old){ counts[day].u=ids.filter(k=>can(k,byDay[day][k])&&!byDay[day][k].mistakes).length; counts[day].w=w; } }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
/* anchors that already ran this week: keeps a test free of the weekly check */
const QUIET={}; QUIET[P+"meta/anchors"]={check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]};
const quiet=o=>Object.assign({},QUIET,o||{});
const block=(f,a0,b0)=>{ const s=fs.readFileSync(f,'utf8'), a=s.indexOf(a0), b=s.indexOf(b0); return a>=0&&b>a ? s.slice(a,b) : ""; };

(async()=>{
  /* ---------- part 1: counting a time you pick (no browser) ---------- */
  const section0=(name,fn)=>{ console.log('— '+name+' —'); try{ fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const pat=block(APP,'/* PAT:BEGIN','/* PAT:END */'), mc=block(APP,'/* MC:BEGIN','/* MC:END */');
  const C={}; vm.createContext(C);
  section0("Counting a time you pick, still a block of its own", ()=>{
    ok("the counting is still one block with no database or screen in it", pat.length>0 && !/docRef|document\.|\$\(|localStorage/.test(pat));
    vm.runInContext(mc+pat,C);
    const chk={v:2,model:MODEL,own:false,skip:[],labels:C.MC_LABELS,win:2000};
    const recs=[{rid:"r1",day:"d",e:REC(NOW-1*D,TXT(300,"a"))},{rid:"r2",day:"d",e:REC(NOW-5*D,TXT(1500,"b"))},
      {rid:"r3",day:"d",e:REC(NOW-10*D,TXT(900,"c"))},{rid:"r4",day:"d",e:REC(NOW-40*D,TXT(400,"d"))}];
    const def=C.patCount(recs,chk).lines.writing;
    ok("Last 2,000 words stays as before: newest first, the crossing practice whole ("+def.words+")", def.words===2700 && def.n===3);
    const w7=C.patCount(recs,Object.assign({},chk,{win:Infinity,from:NOW-7*D})).lines.writing;
    ok("a start only: the practices since then ("+w7.words+", "+w7.n+")", w7.words===1800 && w7.n===2 && w7.from===recs[1].e.at && w7.to===recs[0].e.at);
    const wd=C.patCount(recs,Object.assign({},chk,{win:Infinity,from:NOW-12*D,to:NOW-3*D})).lines.writing;
    ok("a start and an end: only the practices inside ("+wd.words+")", wd.words===2400 && wd.n===2 && wd.items.every(x=>x.rid==="r2"||x.rid==="r3"));
    const wa=C.patCount(recs,Object.assign({},chk,{win:Infinity})).lines.writing;
    ok("All: every word, past 2,000 ("+wa.words+")", wa.words===3100 && wa.n===4);
    const we=C.patCount(recs,Object.assign({},chk,{win:Infinity,from:NOW-100*D,to:NOW-60*D})).lines.writing;
    ok("a time with nothing in it: nothing counted", we.words===0 && we.n===0);
  });

  /* ---------- part 2: the page (the claude.ai stand-in) ---------- */
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  let p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls)=>{ const u='file://'+process.cwd()+'/'+MOCKFILE;
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls])=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); for(const k in ls||{}) localStorage.setItem(k,ls[k]); },[db||{},ls||{}]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700); };
  const again=async()=>{ await p.reload(); await p.waitForTimeout(700); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const meta=async()=>(await dbAll())[P+"meta/history"];
  const rec=async(rid)=>{ const d=await dbAll(); for(const k in d) if(k.startsWith(P+"history/") && d[k].records && d[k].records[rid]) return d[k].records[rid]; return null; };
  const calls=()=>p.evaluate(()=>(window.__mcCalls||[]).length);
  const prompts=()=>p.evaluate(()=>(window.__mcCalls||[]).map(c=>c.prompt));
  const reads=()=>p.evaluate(()=>window.__reads||[]);
  const ls=k=>p.evaluate(k=>localStorage.getItem(k),k);
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const openPat=async()=>{ await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3); };
  const sec=ln=>'#pat-host .patsec[data-line="'+ln+'"]';
  const bar=async ln=>p.textContent('#pat-progress .prog-row[data-line="'+ln+'"] .prog-num');

  await section("Words practised: one bar per line, from the counts; old counts get their words once", async()=>{
    const d1=ymd(DAY(1)), d3=ymd(DAY(3)), d4=ymd(DAY(4)), d5=ymd(DAY(5)), a={}, c={}, e={}, f={};
    a.W1=REC(DAY(1),TXT(640,"wa")); a.T1=Object.assign(OLD(DAY(1)+1000,TXT(500,"tr")),{test:true});
    c.C1=CHAT(DAY(3),[TXT(150,"ca"),TXT(150,"cb")]);
    e[AI]=OLD(DAY(4),TXT(800,"ai"));
    f.S1=SPOT(DAY(5),TXT(20,"sa")); f.S0=SPOT(DAY(5)+1000,""); f.K1=CMP(DAY(5)+2000,[TXT(15,"ka"),TXT(15,"kb")]);
    await start(quiet(SEED({[d1]:a,[d3]:c,[d4]:e,[d5]:f},null,true)));
    await openPat();
    await until(async()=>!(await p.$('#pat-counting')) && await p.$('#pat-progress'),6000);
    ok("a block at the top of Patterns: Words practised, goal 2,000 in each", (await p.textContent('#pat-progress h2')).includes("Words practised") && (await p.textContent('#pat-progress h2')).includes("goal: 2,000 words in each"));
    ok("the three lines in order", (await p.$$eval('#pat-progress .prog-row',xs=>xs.map(x=>x.getAttribute('data-line')))).join()==="writing,conversation,short");
    ok("writing: 640 / 2,000 words (a test run and an AI-written text don't count) ("+(await bar("writing"))+")", (await bar("writing"))==="640 / 2,000 words");
    ok("conversation: 300 / 2,000 words, checked or not ("+(await bar("conversation"))+")", (await bar("conversation"))==="300 / 2,000 words");
    ok("short answers: a Spot it and a Compare, 50 / 2,000 words ("+(await bar("short"))+")", (await bar("short"))==="50 / 2,000 words");
    const wd=await p.$eval('#pat-progress .prog-row[data-line="writing"] .prog-fill',x=>x.getBoundingClientRect().width/x.parentElement.getBoundingClientRect().width);
    ok("the bar fills to its share of 2,000 ("+wd.toFixed(2)+")", Math.abs(wd-0.32)<0.02);
    const m=await until(async()=>{ const m=await meta(); return m && m.counts[d5] && m.counts[d5].w && m.counts[d1].w && m.counts[d3].w && m.counts[d4].w && m; });
    ok("the old counts were written again with words and what the check can still take", !!m && JSON.stringify(m.counts[d1])===JSON.stringify({n:1,t:1,m:1,u:0,w:{writing:640,conversation:0,short:0}})
      && JSON.stringify(m.counts[d5])===JSON.stringify({n:3,t:0,m:0,u:2,w:{writing:0,conversation:0,short:50}}));
    ok("…an AI-written text is a practice, but has no words and nothing to check", !!m && JSON.stringify(m.counts[d4])===JSON.stringify({n:1,t:0,m:0,u:0,w:{writing:0,conversation:0,short:0}}));
    ok("no request to Claude for any of it", (await calls())===0);
    await again(); await p.evaluate(()=>{ window.__reads=[]; }); await openPat(); await p.waitForTimeout(900);
    const r=(await reads()).filter(x=>x.indexOf(P+"history/")===0);
    ok("the next visit reads no day for the bars, only the checked day the sections count ("+r.map(x=>x.slice(-10)).join(", ")+")", r.every(x=>x===P+"history/"+d1) && (await bar("writing"))==="640 / 2,000 words");
    const big={}; big.B1=REC(DAY(2),TXT(3450,"bb"));
    await start(quiet(SEED({[ymd(DAY(2))]:big})));
    await openPat(); await p.waitForTimeout(500);
    ok("2,000 or more: a full bar with the total ("+(await bar("writing"))+")", (await bar("writing"))==="3,450 words · goal reached" && (await p.getAttribute('#pat-progress .prog-row[data-line="writing"]','class')).includes("full"));
    ok("…and the full bar is a different colour", await p.evaluate(()=>{ const f=document.querySelectorAll('#pat-progress .prog-fill'); return getComputedStyle(f[0]).backgroundColor!==getComputedStyle(f[1]).backgroundColor; }));
  });

  /* three practices with no check, a test run, an AI-written text and an empty Spot it */
  const OLDSET=()=>{ const a={}, b2={}, c={}, d={}, e={};
    a.W1=REC(DAY(1),TXT(700,"wa"));
    b2.U1=OLD(DAY(10),TXT(200,"ua")); b2.T1=Object.assign(OLD(DAY(10)+1000,TXT(300,"ta")),{test:true});
    c.U2=CHAT(DAY(12),[TXT(40,"ub"),TXT(30,"uc")]); c.S0=SPOT(DAY(12)+1000,"");
    d.U3=CMP(DAY(14),[TXT(12,"ud"),TXT(10,"ue")]);
    e[AI]=OLD(DAY(16),TXT(400,"ai"));
    return {[ymd(DAY(1))]:a,[ymd(DAY(10))]:b2,[ymd(DAY(12))]:c,[ymd(DAY(14))]:d,[ymd(DAY(16))]:e}; };

  await section("Your older practices: one tap checks them all, newest first, one at a time", async()=>{
    const S=OLDSET(), before=JSON.parse(JSON.stringify(S[ymd(DAY(10))].U1));
    await start(quiet(SEED(S)),{__mcDelay:"250"});
    await openPat(); await p.waitForTimeout(500);
    ok("the box at the top says how many have no check yet ("+(await p.textContent('#pat-older p'))+")", (await p.textContent('#pat-older p'))==="3 practices have no mistake check yet (mostly from before Oct 28), so they aren't counted.");
    ok("…what checking sends, and a button", (await p.textContent('#pat-older')).includes("one request to Claude for each, one at a time") && (await p.textContent('#pat-older-go'))==="Check them now");
    ok("nothing is checked without the tap", (await calls())===0);
    await p.click('#pat-older-go');
    await until(async()=>(await calls())>=3 && (await p.textContent('#pat-older')).includes("All your practices"),6000);
    const pr=await prompts();
    ok("three requests, newest first ("+pr.map(x=>(x.match(/\b(ua|ub|ud)a\b/)||[""])[0]).join(", ")+")", pr.length===3 && /\buaa\b/.test(pr[0]) && /\buba\b/.test(pr[1]) && /\buda\b/.test(pr[2]));
    const u1=await until(async()=>{ const r=await rec("U1"); return r&&r.mistakes&&r; });
    ok("each is marked like a new practice (version 2, the named model)", !!u1 && u1.mistakes.v===2 && u1.mistakes.asked===MODEL && u1.mistakes.model===MODEL && !!(await rec("U2")).mistakes && !!(await rec("U3")).mistakes);
    ok("…and nothing else of the practice changed", !!u1 && u1.you===before.you && u1.at===before.at && u1.before===true && JSON.stringify(u1.task)===JSON.stringify(before.task) && JSON.stringify(u1.from)===JSON.stringify(before.from));
    ok("left out: a test run, an AI-written text and an empty Spot it", !(await rec("T1")).mistakes && !(await rec(AI)).mistakes && !(await rec("S0")).mistakes);
    ok("at the end: \"All your practices have their mistake check now.\"", !!(await until(async()=>(await p.textContent('#pat-older')).includes("All your practices have their mistake check now."))));
    ok("…and this device stops carrying it on", (await ls('ss.mcOld'))===null);
    const m=await until(async()=>{ const m=await meta(); return m.counts[ymd(DAY(10))].m===1 && m.counts[ymd(DAY(12))].m===1 && m.counts[ymd(DAY(14))].m===1 && m; });
    ok("the counts follow: checked, and none left to take", !!m && [10,12,14].every(n=>m.counts[ymd(DAY(n))].u===0) && m.counts[ymd(DAY(10))].w.writing===200);
    ok("the sections count them now (writing: 900 words from 2 practices)", (await p.textContent(sec("writing"))).includes("Based on 900 words from 2 practices") && (await p.textContent(sec("conversation"))).includes("Based on 70 words from 1 practice"));
    await again(); await p.waitForTimeout(800);
    ok("the next visit asks nothing", (await calls())===0);
  });

  await section("Pause, carry on, and carrying on by itself on the next visit", async()=>{
    await start(quiet(SEED(OLDSET())),{__mcDelay:"500"});
    await openPat(); await p.waitForTimeout(400);
    await p.click('#pat-older-go');
    await until(async()=>(await calls())>=1);
    ok("while it works: how far it is, and keep SS open", (await p.textContent('#pat-older')).includes("Checking your older practices: 0 of 3 done.") && (await p.textContent('#pat-older')).includes("Keep SS open"));
    await p.click('#pat-older-pause');
    await p.waitForTimeout(1300);
    ok("Pause: the check under way finishes, and no new one starts, so they go into the queue one at a time and a new practice's check goes next ("+(await calls())+")", (await calls())===1 && !!(await rec("U1")).mistakes);
    ok("…it says so, with a way to carry on ("+(await p.textContent('#pat-older p'))+")", (await p.textContent('#pat-older p'))==="Paused: 2 practices still have no mistake check." && (await p.textContent('#pat-older-go'))==="Carry on");
    ok("…and this device won't carry on by itself", (await ls('ss.mcOld'))===null);
    await p.click('#pat-older-go');
    ok("Carry on: the other two, without asking the first again", !!(await until(async()=>(await calls())===3 && (await p.textContent('#pat-older')).includes("All your practices"),6000)) && (await prompts()).filter(x=>/\buaa\b/.test(x)).length===1);
    /* closing SS in the middle: the next visit carries on by itself */
    await start(quiet(SEED(OLDSET())),{__mcDelay:"500"});
    await openPat(); await p.waitForTimeout(400);
    await p.click('#pat-older-go'); await until(async()=>(await calls())>=1);
    ok("after the tap, this device remembers to carry on", (await ls('ss.mcOld'))==="on");
    await again();
    const all=await until(async()=>{ const a=await rec("U1"), c=await rec("U2"), d=await rec("U3"); return a&&c&&d&&a.mistakes&&c.mistakes&&d.mistakes; },8000);
    ok("the next visit carries on by itself, without opening Patterns", !!all && !(await p.isVisible('#v-patterns')));
    ok("…and stops carrying on once none are left", !!(await until(async()=>(await ls('ss.mcOld'))===null,3000)));
  });

  await section("Two failures in a row: it stops, says so, and tries again next visit", async()=>{
    await start(quiet(SEED(OLDSET())),{__mcFail:"1"});
    await openPat(); await p.waitForTimeout(400);
    await p.click('#pat-older-go');
    await until(async()=>(await p.textContent('#pat-older')).includes("couldn't check"),5000); await p.waitForTimeout(500);
    ok("two requests, then it stops ("+(await calls())+")", (await calls())===2);
    ok("it says what happened and when it tries again ("+(await p.textContent('#pat-older p'))+")", (await p.textContent('#pat-older p'))==="Claude couldn't check your older practices just now (rate_limited). 3 are left: SS tries again the next time you open it." && (await p.textContent('#pat-older-go'))==="Try again now");
    ok("…so this device still carries on next time", (await ls('ss.mcOld'))==="on");
    await p.evaluate(()=>localStorage.removeItem('__mcFail')); await again();
    ok("the next visit checks them all", !!(await until(async()=>{ const a=await rec("U1"), d=await rec("U3"); return a&&d&&a.mistakes&&d.mistakes; },8000)));
  });

  await section("The time row: five choices; it changes only the three sections", async()=>{
    const o={}; [[1,800,"ra"],[3,900,"rb"],[10,700,"rc"],[40,600,"rd"]].forEach(([n,w,t])=>{ (o[ymd(DAY(n))]=o[ymd(DAY(n))]||{})["R"+t]=REC(DAY(n),TXT(w,t)); });
    /* the other two lines full on the newest day, so the sections stop reading at the third day */
    ["conversation","short"].forEach((L,i)=>{ const r=REC(DAY(1)+1000*(i+1),TXT(2100,"f"+i)); r.mistakes.line=L; o[ymd(DAY(1))]["F"+i]=r; });
    await start(quiet(SEED(o)));
    await openPat(); await p.waitForTimeout(600);
    const chips=await p.$$eval('#pat-range .chip',xs=>xs.map(x=>x.textContent+"|"+x.getAttribute('aria-pressed')));
    ok("five buttons above the sections, Last 2,000 words chosen ("+chips.join("; ")+")", chips.join(";")==="Last 2,000 words|true;Last 7 days|false;Last 30 days|false;All|false;Pick dates|false");
    ok("they sit between the bars and the sections", await p.evaluate(()=>{ const t=document.querySelector('#pat-top').getBoundingClientRect(), r=document.querySelector('#pat-range').getBoundingClientRect(), h=document.querySelector('#pat-host').getBoundingClientRect(); return t.bottom<=r.top+1 && r.bottom<=h.top+1; }));
    ok("Last 2,000 words: as before", (await p.textContent(sec("writing"))).includes("Based on 2,400 words from 3 practices") && (await p.textContent(sec("writing"))).includes("your last 2,000."));
    const barW=await bar("writing"), pm0=JSON.stringify((await dbAll())[P+"meta/patterns"].lines);
    await p.evaluate(()=>{ window.__reads=[]; });
    await p.click('#pat-range .chip[data-r="7"]'); await p.waitForTimeout(500);
    ok("Last 7 days: only those practices, every word ("+(await p.textContent(sec("writing"))).slice(0,60)+")", (await p.textContent(sec("writing"))).includes("Based on 1,700 words from 2 practices") && !(await p.textContent(sec("writing"))).includes("your last 2,000"));
    ok("…the button shows it's chosen", (await p.getAttribute('#pat-range .chip[data-r="7"]','aria-pressed'))==="true" && (await p.getAttribute('#pat-range .chip[data-r="win"]','aria-pressed'))==="false");
    ok("…and nothing more was read for it", (await reads()).filter(x=>x.indexOf(P+"history/")===0).length===0);
    await p.click('#pat-range .chip[data-r="30"]'); await p.waitForTimeout(500);
    ok("Last 30 days", (await p.textContent(sec("writing"))).includes("Based on 2,400 words from 3 practices"));
    await p.click('#pat-range .chip[data-r="all"]'); await p.waitForTimeout(600);
    ok("All: every practice, past 2,000 words", (await p.textContent(sec("writing"))).includes("Based on 3,000 words from 4 practices"));
    const r=(await reads()).filter(x=>x.indexOf(P+"history/")===0);
    ok("…reading only the day it didn't have yet ("+r.map(x=>x.slice(-10)).join(", ")+")", r.length===1 && r[0]===P+"history/"+ymd(DAY(40)));
    await p.click('#pat-range .chip[data-r="dates"]'); await p.waitForTimeout(400);
    ok("Pick dates: two date boxes, the last 30 days to start with", await p.isVisible('#pat-from') && await p.isVisible('#pat-to') && (await p.inputValue('#pat-from'))===ymd(NOW-29*D) && (await p.inputValue('#pat-to'))===ymd(NOW));
    await p.fill('#pat-from',ymd(DAY(12))); await p.dispatchEvent('#pat-from','change');
    await p.fill('#pat-to',ymd(DAY(2))); await p.dispatchEvent('#pat-to','change'); await p.waitForTimeout(500);
    ok("…the sections count those days only", (await p.textContent(sec("writing"))).includes("Based on 1,600 words from 2 practices"));
    ok("the bars, the town's copy and the drift check stay on your last 2,000 words", (await bar("writing"))===barW && JSON.stringify((await dbAll())[P+"meta/patterns"].lines)===pm0);
    await again(); await openPat(); await p.waitForTimeout(700);
    ok("remembered on this device: the next visit opens on the same dates", (await p.getAttribute('#pat-range .chip[data-r="dates"]','aria-pressed'))==="true" && (await p.inputValue('#pat-from'))===ymd(DAY(12)) && (await p.textContent(sec("writing"))).includes("Based on 1,600 words from 2 practices"));
    await p.fill('#pat-from',ymd(DAY(90))); await p.dispatchEvent('#pat-from','change');
    await p.fill('#pat-to',ymd(DAY(80))); await p.dispatchEvent('#pat-to','change'); await p.waitForTimeout(500);
    ok("a time with nothing in it says so", (await p.textContent(sec("writing"))).includes("Nothing counted in this time.") && (await p.textContent(sec("short"))).includes("Nothing counted in this time."));
    await p.click('#pat-range .chip[data-r="win"]'); await p.waitForTimeout(400);
    ok("back to Last 2,000 words: as before, and nothing kept on this device", (await p.textContent(sec("writing"))).includes("your last 2,000.") && (await ls('ss.patRange'))===null && !(await p.isVisible('#pat-dates')));
    ok("no request to Claude for any of it", (await calls())===0);
  });

  await section("Phone: the bars, the box and the time row fit", async()=>{
    for(const w of [320,360,390]){
      const q=await b.newPage({viewport:{width:w,height:800}}); q.on('pageerror',e=>errs.push(e.message));
      const u='file://'+process.cwd()+'/'+MOCKFILE;
      await q.goto(u); await q.evaluate(d=>{ localStorage.clear(); localStorage.setItem('__mockdb',JSON.stringify(d)); localStorage.setItem('ss.patRange',JSON.stringify({k:"dates",from:"2026-10-01",to:"2026-11-02"})); },quiet(SEED(OLDSET())));
      await q.goto(u+'#db'); await q.reload(); await q.waitForTimeout(800);
      await q.click('#nav-patterns'); await q.waitForTimeout(900);
      ok(w+" px: the page doesn't scroll sideways", await q.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      ok(w+" px: the time buttons and date boxes stay on the screen", await q.$$eval('#pat-range .chip, #pat-dates input',xs=>xs.length===7 && xs.every(x=>{ const r=x.getBoundingClientRect(); return r.left>=0 && r.right<=window.innerWidth+0.5; })));
      ok(w+" px: each progress row stays inside its card", await q.$$eval('#pat-progress .prog-row',xs=>xs.length===3 && xs.every(x=>{ const r=x.getBoundingClientRect(), c=x.closest('.patprog').getBoundingClientRect(); return r.left>=c.left-0.5 && r.right<=c.right+0.5; })));
      ok(w+" px: the older-practice box and its button fit", await q.evaluate(()=>{ const b=document.querySelector('#pat-older-go'), x=document.querySelector('#pat-older'); if(!b||!x) return false; const r=b.getBoundingClientRect(), c=x.getBoundingClientRect(); return r.right<=c.right+0.5 && c.right<=window.innerWidth+0.5; }));
      await q.close();
    }
  });

  ok("no page errors ("+errs.slice(0,2).join(" | ")+")", errs.length===0);
  await b.close();
})();
