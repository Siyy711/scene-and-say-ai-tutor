// v49 (M6 "Count and show your mistake patterns", plan of 2 Nov): a Patterns page ranks your own mistakes per line
// (writing, conversation, short answers), per 100 words, over your last 2,000 words of each line. It counts what the
// mistake check (M5) stored and sends nothing new to Claude for that. Only practices marked by the current check count;
// older ones are re-marked when you tap, and a practice another model answered goes back on the list by itself.
// The town shows one line with your top mistake (read from meta/patterns, never the history). A weekly anchor check
// marks up to 3 of your practices again and compares the labels with their first marking (kappa); under .8 two weeks
// in a row shows a warning. Restore puts meta/anchors back when it's missing.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), path=require('path'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const APP=process.argv[3]||'../app/scene-and-say.html';
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const weekKey=t=>{ const d=new Date(t); d.setHours(12,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d.getTime()); };
const MODEL="claude-sonnet-5-5", MCSTART="You check an English learner's own words for research";
/* the app's own fingerprint and word count, so a seeded check belongs to its words */
const mcHash=t=>{ let h=5381; t=String(t); for(let i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return t.length+"-"+h.toString(36); };
const words=s=>(String(s).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g)||[]).length;
/* a text of n words; the first three words carry the tag, so each text is different */
const TXT=(n,tag)=>[tag+"a",tag+"b",tag+"c"].concat(Array.from({length:Math.max(0,n-3)},(_,i)=>"w"+i)).join(" ")+".";
const IT=(label,original,extra)=>Object.assign({original,fixed:original+" (fixed)",label,labelAsked:"",real:true,zh:"no",zhWhy:"",why:"Because.",inText:true},extra||{});
/* a story entry whose check fits its words. line: the line the check stored */
const REC=(at,text,items,line,mext,extra)=>Object.assign({kind:"story",at,doneAt:at,test:false,version:"v48",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{},
  mistakes:Object.assign({v:2,at:at+1000,of:mcHash(text.trim()),line:line||"writing",words:words(text),version:"v48",asked:MODEL,model:MODEL,tier:"default",items},mext||{})},extra||{});
/* history documents and their counts in meta/history (the one-time copy already ran). v50: the counts carry the words
   per line and the practices the check can still take, as the app writes them (counts without them: test46) */
const LINE={story:"writing",task:"writing",chat:"conversation",spot:"short",compare:"short"};
const SEED=(byDay,extra)=>{ const db={}, counts={};
  for(const day in byDay){ db[P+"history/"+day]={day,part:1,records:byDay[day]}; const rs=Object.values(byDay[day]), w={writing:0,conversation:0,short:0};
    rs.forEach(r=>{ if(!r.test && LINE[r.kind] && r.you) w[LINE[r.kind]]+=words(r.you); });
    counts[day]={n:rs.filter(r=>!r.test).length,t:rs.filter(r=>r.test).length,m:rs.filter(r=>!r.test&&r.mistakes).length,
      u:rs.filter(r=>!r.test&&!r.mistakes&&LINE[r.kind]&&r.you).length,w}; }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
/* anchors that already ran this week: keeps a test free of the weekly check */
const QUIET={}; QUIET[P+"meta/anchors"]={check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]};
const quiet=o=>Object.assign({},QUIET,o||{});
const block=(f,a0,b0)=>{ const s=fs.readFileSync(f,'utf8'), a=s.indexOf(a0), b=s.indexOf(b0); return a>=0&&b>a ? s.slice(a,b) : ""; };

(async()=>{
  /* ---------- part 1: the counting on its own (no browser) ---------- */
  const section0=(name,fn)=>{ console.log('— '+name+' —'); try{ fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const pat=block(APP,'/* PAT:BEGIN','/* PAT:END */'), mc=block(APP,'/* MC:BEGIN','/* MC:END */');
  const C={}; vm.createContext(C);
  section0("Counting: a block of its own, with the rules from the plan", ()=>{
    ok("the counting is one block (PAT:BEGIN … PAT:END) with no database or screen in it", pat.length>0 && !/docRef|document\.|\$\(|localStorage/.test(pat));
    vm.runInContext(mc+pat,C);
    const chk={v:2,model:MODEL,own:false,skip:["o-ai"],labels:C.MC_LABELS,win:2000};
    const H=(n)=>NOW-n*3600000;
    const recs=[
      {rid:"r1",day:"d",e:REC(H(1),TXT(300,"a"),[IT("articles","x1"),IT("articles","x2"),IT("prepositions","x3"),IT("word_choice","x4",{real:false}),IT("tense","x5",{inText:false})])},
      {rid:"r2",day:"d",e:REC(H(2),TXT(500,"b"),[IT("tense","t")],"writing",null,{test:true})},
      {rid:"o-ai",day:"d",e:REC(H(3),TXT(500,"c"),[IT("tense","t")])},
      {rid:"r4",day:"d",e:REC(H(4),TXT(100,"d"),[IT("tense","t")],"writing",{v:1})},
      {rid:"r5",day:"d",e:REC(H(5),TXT(100,"e"),[IT("tense","t")],"writing",{asked:"claude-opus-5-5",model:"claude-opus-5-5"})},
      {rid:"r6",day:"d",e:REC(H(6),TXT(100,"f"),[IT("tense","t")],"writing",{model:""})},
      {rid:"r7",day:"d",e:{kind:"story",at:H(7),you:"No check yet.",test:false}},
      {rid:"r8",day:"d",e:REC(H(8),TXT(100,"g"),[IT("sentence_structure","s1"),IT("pronouns","s2")],"conversation")},
      {rid:"w1",day:"d",e:REC(NOW-2*D,TXT(1500,"h"),[1,2,3,4,5].map(i=>IT("tense","t"+i)))},
      {rid:"w2",day:"d",e:REC(NOW-3*D,TXT(400,"i"),[IT("collocation","c1")])},
      {rid:"w3",day:"d",e:REC(NOW-4*D,TXT(200,"j"),[IT("register","g1")])}];
    /* shuffled on purpose: the counting must go newest first by itself */
    const r=C.patCount([recs[9],recs[3],recs[0],recs[10],recs[7],recs[1],recs[8],recs[5],recs[2],recs[4],recs[6]],chk), W=r.lines.writing;
    ok("left out: test runs, the AI-written texts, and practices with no check", W.items.every(x=>["r2","o-ai","r7"].indexOf(x.rid)<0) && r.old.concat(r.gauge).every(x=>["r2","o-ai","r7"].indexOf(x.rid)<0));
    ok("another version or another named model: listed as older, not counted ("+r.old.map(x=>x.rid).join(",")+")", r.old.map(x=>x.rid).sort().join()==="r4,r5" && W.items.every(x=>x.rid!=="r4"&&x.rid!=="r5"));
    ok("the same check answered by another model: listed apart, not counted", r.gauge.length===1 && r.gauge[0].rid==="r6" && W.items.every(x=>x.rid!=="r6"));
    ok("only real mistakes whose words are in the text count", W.labels.word_choice===undefined && W.labels.tense===5 && W.labels.articles===2);
    ok("the window goes newest first; the practice that crosses 2,000 words counts whole, older ones don't ("+W.words+" words)", W.words===2200 && W.n===3 && W.labels.collocation===1 && W.labels.register===undefined);
    ok("the three lines stay apart", r.lines.conversation.words===100 && r.lines.conversation.labels.sentence_structure===1 && W.labels.sentence_structure===undefined && r.lines.short.words===0 && r.lines.short.n===0);
    ok("an unknown label counts as Other", r.lines.conversation.labels.other===1 && r.lines.conversation.groups.Other===1);
    ok("labels sort longest first, ties in the label list's order ("+W.rank.join(",")+")", W.rank.join(",")==="tense,articles,prepositions,collocation");
    ok("group totals add up (Grammar 8, Naturalness 1)", W.groups.Grammar===8 && W.groups.Naturalness===1 && W.mistakes===9);
    ok("per 100 words, one decimal", C.patPer100(5,2200)===0.2 && C.patPer100(9,2200)===0.4 && C.patPer100(3,0)===0);
    ok("the anchor candidate: the longest counted practice with at least 5 real mistakes", W.cand && W.cand.rid==="w1" && W.cand.n===5 && r.lines.conversation.cand===null);
    ok("first and last dates of the window", W.to===recs[0].e.at && W.from===recs[9].e.at);
    const own=C.patCount([{rid:"k",day:"d",e:REC(NOW,TXT(50,"k"),[IT("tense","t")],"writing",{asked:"",model:"OpenAI · gpt-5.4-mini",tier:"own"})}],{v:2,model:"OpenAI · gpt-5.4-mini",own:true,labels:C.MC_LABELS});
    ok("own-key version: its own service and model count as the current check", own.lines.writing.n===1 && !own.old.length);
  });
  section0("Kappa and pairing, as in the M5 trial's scoring", ()=>{
    ok("kappa: always the same = 1; no better than chance = 0; nothing to compare = null", C.patKappa([["a","a"],["b","b"]])===1 && C.patKappa([["a","a"],["a","b"],["b","b"],["b","a"]])===0 && C.patKappa([])===null);
    const k=C.patKappa([].concat(Array(8).fill(["a","a"]),[["b","b"],["a","b"]]));
    ok("kappa on a known case (.9 the same, .74 by chance → .62): "+(k&&k.toFixed(3)), Math.abs(k-0.6154)<0.001);
    ok("one label used by both sides throughout: 1", C.patKappa([["a","a"],["a","a"]])===1);
    const pr=C.patPair([{original:"the next plan",label:"articles"},{original:"discuss about",label:"prepositions"}],
      [{original:"discuss about it",label:"prepositions"},{original:"next plan",label:"articles"},{original:"The next plan",label:"word_choice"}]);
    ok("pairs by words: the same words first, then the closest overlap ("+JSON.stringify(pr)+")", pr.length===2 && pr.some(p=>p[0]==="articles"&&p[1]==="word_choice") && pr.some(p=>p[0]==="prepositions"&&p[1]==="prepositions"));
    ok("one to one: two items can't share one partner", C.patPair([{original:"plan",label:"a"},{original:"plan",label:"b"}],[{original:"plan",label:"a"}]).length===1);
  });

  /* ---------- part 2: the page (the claude.ai stand-in) ---------- */
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  let p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls,file,keep)=>{ const u='file://'+process.cwd()+'/'+(file||MOCKFILE);
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls,keep])=>{ if(!keep){ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); } for(const k in ls||{}) localStorage.setItem(k,ls[k]); },[db||{},ls||{},!!keep]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700); };
  const again=async()=>{ await p.reload(); await p.waitForTimeout(700); };   /* a new visit, same data */
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const rec=async(rid)=>{ const d=await dbAll(); for(const k in d) if(k.startsWith(P+"history/") && d[k].records && d[k].records[rid]) return d[k].records[rid]; return null; };
  const calls=()=>p.evaluate(()=>(window.__mcCalls||[]).length);
  const reads=()=>p.evaluate(()=>window.__reads||[]);
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const openPat=async()=>{ await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3); };
  const sec=ln=>'#pat-host .patsec[data-line="'+ln+'"]';

  await section("A fifth tab opens the Patterns page", async()=>{
    await start(quiet(SEED({})));
    ok("a Patterns tab after Compare", (await p.$$eval('.navbtn',ns=>ns.map(n=>n.id))).join()==="nav-practice,nav-words,nav-cards,nav-compare,nav-patterns");
    await p.click('#nav-patterns'); await p.waitForTimeout(400);
    ok("it opens its own page, and only that page", await p.isVisible('#v-patterns') && !(await p.isVisible('#v-themes')) && (await p.getAttribute('#nav-patterns','aria-current'))==="true" && (await p.getAttribute('#nav-practice','aria-current'))==="false");
    ok("the page says what it counts", (await p.textContent('#v-patterns .lede'))==="The mistakes you make most." && (await p.textContent('#v-patterns .sub')).includes("your last 2,000 words"));
    ok("with nothing checked yet: three empty lines, each saying so", (await p.$$('#pat-host .patsec')).length===3 && (await p.textContent(sec("writing"))).includes("Nothing counted yet"));
    await p.click('#nav-practice'); await p.waitForTimeout(300);
    ok("Practice takes you back to the town", await p.isVisible('#v-themes') && !(await p.isVisible('#v-patterns')) && (await p.getAttribute('#nav-patterns','aria-current'))==="false");
  });

  await section("The page: each line with its words, too early below 500, bars by label, your sentences behind a bar", async()=>{
    const d1=ymd(DAY(1)), d2=ymd(DAY(2)), o={}, o2={};
    o.W1=REC(DAY(1),TXT(800,"wa"),[IT("articles","discuss next plan"),IT("articles","wa1"),IT("articles","wa2"),IT("tense","yesterday I go"),IT("collocation","do a mistake")]);
    o.C1=REC(DAY(1)+60000,TXT(300,"ca"),[IT("prepositions","discuss about it")],"conversation");
    o2.W2=REC(DAY(2),TXT(440,"wb"),[IT("articles","wb1"),IT("sentence_structure","because so")]);
    await start(quiet(SEED({[d1]:o,[d2]:o2})));
    await openPat();
    const W=await p.textContent(sec("writing")), Cv=await p.textContent(sec("conversation")), S=await p.textContent(sec("short"));
    ok("writing: based on 1,240 words from 2 practices, with the dates ("+W.slice(0,90)+")", W.includes("Based on 1,240 words from 2 practices") && W.includes(new Date(DAY(2)).toLocaleString("en-US",{month:"short"})));
    ok("writing is past 500 words: no 'too early'", !W.includes("Too early to trust"));
    ok("conversation has 300 words: 'too early to trust'", Cv.includes("Based on 300 words from 1 practice") && Cv.includes("Too early to trust"));
    ok("short answers: nothing counted yet", S.includes("Nothing counted yet") && !(await p.$$(sec("short")+' .pat-bar')).length);
    const bars=await p.$$eval(sec("writing")+' .pat-bar',xs=>xs.map(x=>x.getAttribute('data-label')+"|"+x.querySelector('.pat-num').textContent));
    ok("bars longest first, with mistakes per 100 words and the count ("+bars.join("; ")+")", bars.join(";")==="articles|0.3 per 100 words · 4;tense|0.1 per 100 words · 1;sentence_structure|0.1 per 100 words · 1;collocation|0.1 per 100 words · 1");
    const g=await p.$$eval(sec("writing")+' .pat-groups span',xs=>xs.map(x=>x.getAttribute('data-g')+":"+x.textContent));
    ok("group totals above the bars, coloured by group ("+g.join("; ")+")", g.join(";")==="grammar:Grammar: 0.4 per 100 words;logic:Sentence logic: 0.1 per 100 words;natural:Naturalness: 0.1 per 100 words");
    const col=await p.$$eval(sec("writing")+' .pat-bars li',xs=>xs.map(x=>getComputedStyle(x.querySelector('.pat-fill')).backgroundColor));
    ok("each bar takes its group's colour (grammar bars alike, the others different)", col[0]===col[1] && col[0]!==col[2] && col[2]!==col[3]);
    const w=await p.$$eval(sec("writing")+' .pat-fill',xs=>xs.map(x=>x.getBoundingClientRect().width));
    ok("the longest bar is the widest", w[0]>w[1]*3);
    await p.click(sec("writing")+' .pat-bar[data-label="articles"]'); await p.waitForTimeout(200);
    const items=await p.$$eval(sec("writing")+' .pat-items .pat-item',xs=>xs.map(x=>x.textContent));
    ok("tapping a bar shows your own words → the fix, newest first ("+items.length+")", items.length===4 && items[0].startsWith("discuss next plan → discuss next plan (fixed)") && items[3].startsWith("wb1 → "));
    ok("…and says it is open", (await p.getAttribute(sec("writing")+' .pat-bar[data-label="articles"]','aria-expanded'))==="true");
    await p.click(sec("writing")+' .pat-bar[data-label="articles"]'); await p.waitForTimeout(200);
    ok("tapping again closes it", !(await p.$$(sec("writing")+' .pat-items')).length);
    const notes=await p.textContent('#pat-notes');
    ok("the notes say which check is counted, and that single labels aren't checked yet", notes.includes("mistake check version 2, marked by "+MODEL) && notes.includes("single labels haven't been checked one by one yet"));
    const pm=(await dbAll())[P+"meta/patterns"];
    ok("the town's copy (meta/patterns) holds each line's words and top label", !!pm && pm.check.v===2 && pm.check.model===MODEL && pm.lines.writing.words===1240 && pm.lines.writing.top.label==="articles" && pm.lines.writing.top.per100===0.3 && pm.lines.short.top===null);
    ok("…and the anchor candidate (W1 has 5 real mistakes)", pm.cand.writing && pm.cand.writing.rid==="W1" && pm.cand.writing.day===d1 && pm.cand.conversation===null);
    ok("no request to Claude for any of this", (await calls())===0);
  });

  await section("Reading: newest day first, stops at 2,000 words per line, never lists the history", async()=>{
    const d1=ymd(DAY(1)), d2=ymd(DAY(2)), d3=ymd(DAY(3)), d5=ymd(DAY(5)), a={}, bb={}, c={}, e={};
    a.W1=REC(DAY(1),TXT(1200,"ra"),[IT("articles","x")]); a.C1=REC(DAY(1)+1000,TXT(2100,"rb"),[IT("tense","y")],"conversation"); a.S1=REC(DAY(1)+2000,TXT(2050,"rc"),[IT("nouns","z")],"short");
    bb.W2=REC(DAY(2),TXT(900,"rd"),[IT("collocation","q")]);
    c.U1={kind:"story",at:DAY(3),you:"Before the check.",test:false};
    e.W3=REC(DAY(5),TXT(500,"re"),[IT("register","r")]);
    await start(quiet(SEED({[d1]:a,[d2]:bb,[d3]:c,[d5]:e})));
    await p.evaluate(()=>{ window.__reads=[]; });
    await openPat();
    await until(async()=>(await dbAll())[P+"meta/patterns"]);
    const r=(await reads()).filter(x=>x.indexOf(P+"history")===0);
    ok("it read the two newest days with checks, and stopped ("+r.map(x=>x.slice(-10)).join(", ")+")", r.indexOf(P+"history/"+d1)>=0 && r.indexOf(P+"history/"+d2)>=0 && r.indexOf(P+"history/"+d5)<0);
    ok("a day with no checked practice is never read", r.indexOf(P+"history/"+d3)<0);
    ok("the history is never listed whole", r.every(x=>!x.endsWith("/*")));
    ok("the window: writing 2,100 words (the practice that crosses counts whole), the older day not counted", (await p.textContent(sec("writing"))).includes("Based on 2,100 words from 2 practices") && !(await p.$$(sec("writing")+' .pat-bar[data-label="register"]')).length);
    ok("…your last 2,000", (await p.textContent(sec("writing"))).includes("your last 2,000."));
  });

  await section("The town line: your top mistake, from one small document", async()=>{
    const d1=ymd(DAY(1)), o={}; o.W1=REC(DAY(1),TXT(600,"ta"),[IT("tense","x")]);
    const PM=(wr,cv,chk)=>({[P+"meta/patterns"]:{at:NOW-D,check:chk||{v:2,model:MODEL},lines:{writing:{words:wr,n:3,top:{label:"articles",per100:1.2}},conversation:{words:cv,n:2,top:{label:"prepositions",per100:0.9}},short:{words:0,n:0,top:null}},cand:{writing:null,conversation:null,short:null}}});
    await start(quiet(SEED({[d1]:o},PM(1240,300))));
    await until(async()=>p.isVisible('#patline'));
    ok("on the town, under the reviews: \"Your top mistake lately: articles and determiners, in writing.\"", (await p.textContent('#patline .patline-in span'))==="Your top mistake lately: articles and determiners, in writing.");
    await p.waitForTimeout(800);
    ok("opening SS read no history for it ("+(await reads()).filter(x=>x.indexOf("/history/")>=0).length+" reads)", (await reads()).filter(x=>x.indexOf(P+"history/")===0).length===0 && (await reads()).indexOf(P+"meta/patterns")>=0);
    ok("it isn't a second filled button on the town", await p.evaluate(()=>{ const x=document.querySelector('#patline-go'), acc=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); return !!x && getComputedStyle(x).backgroundColor!=="rgb(255, 205, 60)"; }));
    await p.click('#patline-go'); await p.waitForTimeout(400);
    ok("its button opens Patterns", await p.isVisible('#v-patterns'));
    await start(quiet(SEED({[d1]:o},PM(400,1300))));
    await until(async()=>p.isVisible('#patline'));
    ok("it takes the line with the most words past 500 (conversation here)", (await p.textContent('#patline .patline-in span'))==="Your top mistake lately: prepositions, in conversation.");
    await start(quiet(SEED({[d1]:o},PM(400,300)))); await p.waitForTimeout(900);
    ok("no line past 500 words: no town line", !(await p.isVisible('#patline')));
    await start(quiet(SEED({[d1]:o},PM(1240,300,{v:1,model:MODEL})))); await p.waitForTimeout(900);
    ok("counted by an older check: no town line", !(await p.isVisible('#patline')));
    await start(quiet(SEED({[d1]:o}))); await p.waitForTimeout(900);
    ok("nothing counted yet: no town line", !(await p.isVisible('#patline')));
  });

  await section("Re-marking: only after your tap; the marking before is kept", async()=>{
    const d1=ymd(DAY(1)), o={};
    o.OLD1=REC(DAY(1),TXT(300,"ma"),[IT("tense","x")],"writing",{v:1,asked:"",model:""});
    o.OLD2=REC(DAY(1)+1000,TXT(200,"mb"),[IT("articles","y")],"writing",{asked:"claude-opus-5-5",model:"claude-opus-5-5"});
    o.CUR=REC(DAY(1)+2000,TXT(250,"mc"),[IT("nouns","z")]);
    const before1=JSON.parse(JSON.stringify(o.OLD1.mistakes)), before2=JSON.parse(JSON.stringify(o.OLD2.mistakes));
    await start(quiet(SEED({[d1]:o})));
    await openPat(); await p.waitForTimeout(1200);
    ok("the page says 2 practices were marked by an older check, and offers to re-mark them", (await p.textContent('#pat-old')).startsWith("2 practices were marked by an older check") && (await p.textContent('#pat-remark'))==="Re-mark 2 older practices with the current check");
    ok("only the current one counts until then", (await p.textContent(sec("writing"))).includes("Based on 250 words from 1 practice"));
    ok("nothing is re-marked without the tap", (await calls())===0);
    await p.click('#pat-remark');
    const done=await until(async()=>{ const a=await rec("OLD1"), c=await rec("OLD2"); return a&&c&&a.mistakes.v===2&&a.mistakes.asked===MODEL&&c.mistakes.asked===MODEL&&[a,c]; },8000);
    ok("after the tap both are marked with the current check, one request each", !!done && (await calls())===2);
    ok("each keeps the marking before as mistakesBefore", !!done && JSON.stringify(done[0].mistakesBefore)===JSON.stringify(before1) && JSON.stringify(done[1].mistakesBefore)===JSON.stringify(before2));
    ok("…and nothing else of the practice changed", !!done && done[0].you===o.OLD1.you && done[0].at===o.OLD1.at && done[0].task.title==="A scene");
    await until(async()=>!(await p.$('#pat-old')));
    ok("the page now counts all three, with nothing waiting", (await p.textContent(sec("writing"))).includes("from 3 practices") && !(await p.$('#pat-old')));
    ok("the current one wasn't asked again", (await p.evaluate(()=>(window.__mcCalls||[]).map(c=>c.prompt).join("\n"))).indexOf("mca")<0);
  });

  await section("Another model answered: back on the list by itself, on a later visit, twice at most", async()=>{
    const d1=ymd(DAY(1)), o={};
    o.G=REC(DAY(1),TXT(300,"ga"),[IT("tense","x")],"writing",{model:"",tier:"default"});
    await start(quiet(SEED({[d1]:o})));
    await openPat();
    const fixed=await until(async()=>{ const r=await rec("G"); return r&&r.mistakes.model===MODEL&&r; },6000);
    ok("no tap needed: it was checked again and the named model answered", !!fixed && (await calls())===1);
    ok("…the tier's marking is kept as mistakesBefore", !!fixed && fixed.mistakesBefore && fixed.mistakesBefore.model==="");
    /* the named model can't answer this time either */
    await start(quiet(SEED({[d1]:o})),{__mcNoModel:"1"});
    await openPat(); await until(async()=>(await calls())>=1,4000); await p.waitForTimeout(1200);
    const c1=await calls();
    await again(); await openPat(); await until(async()=>(await calls())>=1,4000); await p.waitForTimeout(1200);
    const c2=await calls();
    await again(); await openPat(); await p.waitForTimeout(1500);
    const c3=await calls();
    ok("still no answer from the named model: once per visit, twice at most ("+[c1,c2,c3].join(", ")+")", c1===1 && c2===1 && c3===0);
    ok("…and the page says it is marked by another model", (await p.textContent('#pat-notes')).includes("1 practice was marked by another model"));
  });

  await section("The weekly anchor check", async()=>{
    const d1=ymd(DAY(1)), d2=ymd(DAY(2)), o={}, o2={};
    const t1=TXT(600,"an"), t2=TXT(400,"ao");
    o.AW=REC(DAY(1),t1,[IT("tense","ana anb anc")].concat(["zebra one","zebra two","zebra three","zebra four","zebra five"].map(x=>IT("articles",x))));
    o2.AC=REC(DAY(2),t2,[IT("tense","aoa aob aoc")].concat(["yak one","yak two","yak three","yak four"].map(x=>IT("prepositions",x))),"conversation");
    const PM={[P+"meta/patterns"]:{at:NOW-D,check:{v:2,model:MODEL},lines:{writing:{words:600,n:1,top:{label:"articles",per100:0.8}},conversation:{words:400,n:1,top:{label:"prepositions",per100:1}},short:{words:0,n:0,top:null}},
      cand:{writing:{rid:"AW",day:d1,words:600,n:6},conversation:{rid:"AC",day:d2,words:400,n:5},short:null}}};
    const recBefore=JSON.stringify(o.AW.mistakes);
    await start(SEED({[d1]:o,[d2]:o2},PM));
    const A=await until(async()=>{ const a=(await dbAll())[P+"meta/anchors"]; return a&&a.runs&&a.runs.length&&a; },8000);
    ok("on a visit with no anchors yet: the candidates become the anchors, with their marking as the base", !!A && A.ids.map(x=>x.rid).join()==="AW,AC" && A.base.AW.length===6 && A.base.AC.length===5 && A.check.v===2 && A.check.model===MODEL);
    ok("…and the first run is this week's, one request per anchor ("+(A&&JSON.stringify(A.runs[0]))+")", !!A && A.runs.length===1 && A.runs[0].week===weekKey(NOW) && A.runs[0].kappa===1 && A.runs[0].n===2 && A.runs[0].model===MODEL && (await calls())===2);
    ok("the practices themselves are not changed by the anchor check", JSON.stringify((await rec("AW")).mistakes)===recBefore);
    await again(); await p.waitForTimeout(1500);
    ok("a second visit the same week: no run", (await calls())===0 && (await dbAll())[P+"meta/anchors"].runs.length===1);
    await openPat();
    ok("Patterns shows the result", (await p.textContent('#pat-anchor')).includes("labels agree 1.00 with the first marking"));
    /* drift: last week under .8, and this week Claude labels the same words differently */
    const base=JSON.parse(JSON.stringify(A)); base.runs=[{at:NOW-7*D,week:weekKey(NOW-7*D),v:2,asked:MODEL,model:MODEL,kappa:0.5,n:10}];
    await start(SEED({[d1]:o,[d2]:o2},Object.assign({},PM,{[P+"meta/anchors"]:base})),{__mcLabel:"articles"});
    await until(async()=>(await dbAll())[P+"meta/anchors"].runs.length===2,8000);
    const r2=(await dbAll())[P+"meta/anchors"].runs;
    ok("a new week: one run, kappa 0 when every label changed ("+JSON.stringify(r2[1])+")", r2.length===2 && r2[1].kappa===0 && r2[1].week===weekKey(NOW));
    await openPat();
    ok("two weeks in a row under .8: a warning on Patterns", (await p.getAttribute('#pat-anchor','class'))==="pat-warn" && (await p.textContent('#pat-anchor')).includes("Claude's labels have moved since the first marking") && (await p.textContent('#pat-anchor')).includes(".50, then .00"));
    base.runs=[{at:NOW-7*D,week:weekKey(NOW-7*D),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:10}];
    await start(SEED({[d1]:o,[d2]:o2},Object.assign({},PM,{[P+"meta/anchors"]:base})),{__mcLabel:"articles"});
    await until(async()=>(await dbAll())[P+"meta/anchors"].runs.length===2,8000);
    await openPat();
    const n1=await p.textContent('#pat-anchor');
    ok("one week under .8 only: a quiet note, no warning", (await p.getAttribute('#pat-anchor','class'))!=="pat-warn" && n1.includes("That's under .8. If next week is under .8 too, a warning shows here."));
    /* a call fails: no run, and it tries again on the next visit */
    base.runs=[{at:NOW-7*D,week:weekKey(NOW-7*D),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:10}];
    await start(SEED({[d1]:o,[d2]:o2},Object.assign({},PM,{[P+"meta/anchors"]:base})),{__mcFail:"1"});
    await p.waitForTimeout(1800);
    ok("a failed call writes no run", (await dbAll())[P+"meta/anchors"].runs.length===1);
    await p.evaluate(()=>localStorage.removeItem('__mcFail')); await again();
    ok("…and the next visit runs it", !!(await until(async()=>(await dbAll())[P+"meta/anchors"].runs.length===2,8000)));
    /* keeps the last 12 runs */
    base.runs=Array.from({length:12},(_,i)=>({at:NOW-(20-i)*7*D,week:weekKey(NOW-(20-i)*7*D),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:10}));
    await start(SEED({[d1]:o,[d2]:o2},Object.assign({},PM,{[P+"meta/anchors"]:base})));
    const r12=await until(async()=>{ const r=(await dbAll())[P+"meta/anchors"].runs; return r[r.length-1].week===weekKey(NOW)&&r; },8000);
    ok("only the last 12 runs are kept", !!r12 && r12.length===12 && r12[0].week===base.runs[1].week);
    /* a new check: new anchors and a new base */
    const oldA=JSON.parse(JSON.stringify(base)); oldA.check={v:1,model:MODEL}; oldA.ids=[{rid:"gone",day:d1,line:"writing"}]; oldA.base={gone:[{original:"x",label:"tense"}]};
    oldA.runs=[{at:NOW,week:weekKey(NOW),v:1,asked:MODEL,model:MODEL,kappa:0.3,n:10}];
    await start(SEED({[d1]:o,[d2]:o2},Object.assign({},PM,{[P+"meta/anchors"]:oldA})));
    const nA=await until(async()=>{ const a=(await dbAll())[P+"meta/anchors"]; return a.check.v===2&&a.runs.some(r=>r.v===2)&&a; },8000);
    ok("when the check changes, the anchors and their base start again", !!nA && nA.ids.map(x=>x.rid).join()==="AW,AC" && !nA.base.gone && nA.picked>NOW);
    await openPat();
    ok("…and an older check's runs don't count for the warning", (await p.getAttribute('#pat-anchor','class'))!=="pat-warn");
  });

  await section("Back up keeps it all; Restore puts the anchors back when they're missing", async()=>{
    const d1=ymd(DAY(1)), o={};
    o.R=REC(DAY(1),TXT(300,"ba"),[IT("tense","x")],"writing",null,{mistakesBefore:{v:1,items:[]}});
    const PM={[P+"meta/patterns"]:{at:NOW,check:{v:2,model:MODEL},lines:{writing:{words:300,n:1,top:{label:"tense",per100:0.3}}},cand:{}}};
    await start(quiet(SEED({[d1]:o},PM)));
    await p.click('#nav-practice'); await p.waitForTimeout(200);
    await p.click('#btn-backup'); await p.waitForTimeout(800);
    const dl=await p.evaluate(()=>(window.__downloads||[]).slice(-1)[0]);
    const bk=dl?JSON.parse(dl.data):{data:{}};
    ok("the backup holds meta/patterns, meta/anchors and mistakesBefore", !!bk.data.meta && !!bk.data.meta.patterns && JSON.stringify(bk.data.meta.anchors)===JSON.stringify(QUIET[P+"meta/anchors"]) && !!bk.data.history[d1].records.R.mistakesBefore);
    await start(SEED({}));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    const db1=await dbAll();
    ok("restored into an account without anchors: they come back exactly", JSON.stringify(db1[P+"meta/anchors"])===JSON.stringify(QUIET[P+"meta/anchors"]));
    ok("…and the practice comes back with mistakesBefore", !!(await rec("R")) && JSON.stringify((await rec("R")).mistakesBefore)===JSON.stringify(o.R.mistakesBefore));
    const mine={check:{v:2,model:MODEL},picked:NOW,ids:[{rid:"mine",day:d1,line:"writing"}],base:{mine:[]},runs:[]};
    await start(Object.assign(SEED({}),{[P+"meta/anchors"]:mine}));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    ok("restored into an account that has anchors: they stay as they were", JSON.stringify((await dbAll())[P+"meta/anchors"])===JSON.stringify(mine));
  });

  await section("A public copy (MC_ON false) shows none of it", async()=>{
    const off=path.join(path.dirname(path.resolve(MOCKFILE)),'preview-mock.patoff.html');
    const html=fs.readFileSync(MOCKFILE,'utf8');
    ok("the switch is on here", html.includes("var MC_ON=true;"));
    fs.writeFileSync(off,html.replace("var MC_ON=true;","var MC_ON=false;"));
    const d1=ymd(DAY(1)), o={}; o.W=REC(DAY(1),TXT(900,"pa"),[IT("tense","x")]);
    const PM={[P+"meta/patterns"]:{at:NOW,check:{v:2,model:MODEL},lines:{writing:{words:900,n:1,top:{label:"tense",per100:0.1}},conversation:{words:0,n:0,top:null},short:{words:0,n:0,top:null}},cand:{writing:{rid:"W",day:d1,words:900,n:1}}}};
    await start(SEED({[d1]:o},PM),null,path.basename(off));
    await p.waitForTimeout(800);
    ok("four tabs, no Patterns", (await p.$$('.navbtn')).length===4 && !(await p.$('#nav-patterns')));
    ok("no town line and no Patterns page: both are taken out, like the tab", !(await p.$('#patline')) && !(await p.$('#v-patterns')));
    ok("…so the page has its nine skies, as before", (await p.$$('main > section .skylight')).length===9);
    ok("no anchors and no requests", !(await dbAll())[P+"meta/anchors"] && (await calls())===0);
    fs.unlinkSync(off);
  });

  await section("Phone: five tabs on one row, and the page fits", async()=>{
    const d1=ymd(DAY(1)), o={};
    o.W=REC(DAY(1),TXT(900,"fa"),[IT("sentence_structure","Because it was late, so I left and then we went home"),IT("collocation","x"),IT("word_order","y")]);
    for(const w of [320,360,390]){
      const q=await b.newPage({viewport:{width:w,height:800}}); q.on('pageerror',e=>errs.push(e.message));
      const u='file://'+process.cwd()+'/'+MOCKFILE;
      await q.goto(u); await q.evaluate(d=>{ localStorage.clear(); localStorage.setItem('__mockdb',JSON.stringify(d)); },quiet(SEED({[d1]:o})));
      await q.goto(u+'#db'); await q.reload(); await q.waitForTimeout(800);
      const tops=await q.$$eval('.navbtn',ns=>ns.map(n=>Math.round(n.getBoundingClientRect().top)));
      ok(w+" px: the five tabs share one row ("+tops.join(", ")+")", tops.length===5 && tops.every(t=>Math.abs(t-tops[0])<=2));
      ok(w+" px: …and fit inside the screen", await q.$$eval('.top-in > *',ns=>ns.every(n=>{ const r=n.getBoundingClientRect(); return r.left>=0 && r.right<=window.innerWidth+0.5; })));
      ok(w+" px: …and never touch each other", await q.$$eval('.navbtn',ns=>ns.every((n,i)=>!i || ns[i-1].getBoundingClientRect().right+3<=n.getBoundingClientRect().left)));
      await q.click('#nav-patterns'); await q.waitForTimeout(900);
      await q.click('.patsec[data-line="writing"] .pat-bar[data-label="sentence_structure"]'); await q.waitForTimeout(200);
      ok(w+" px: the Patterns page doesn't scroll sideways", await q.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      ok(w+" px: each bar's name, track and number stay inside the card", await q.$$eval('.pat-bar',bs=>bs.length>0 && bs.every(x=>{ const r=x.getBoundingClientRect(), c=x.closest('.patsec').getBoundingClientRect(); return r.left>=c.left-0.5 && r.right<=c.right+0.5; })));
      await q.close();
    }
  });

  ok("no page errors ("+errs.slice(0,2).join(" | ")+")", errs.length===0);
  await b.close();
})();
