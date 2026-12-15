// v53 (M7 "Practise your own mistakes", slice B, plan of 3 Nov, Siyy's "Go"): the rules behind each mistake pattern.
// The 8 patterns SS practises each have 2 to 5 rules plus "other", each with a one-line explanation (PAT_RULES). Claude
// picks the rule for each mistake in your top 3 (the 3 most frequent of the 8, lines with 500+ words), 20 per request,
// at most 3 requests per visit, with the mistake check's model. The picks live in meta/rules, apart from the practice
// records. Patterns groups an open bar's mistakes by rule, with the note "Rules picked by Claude, still being checked".
// Back up keeps meta/rules; Restore merges it. The rule trial page (tools/rule-trial.html) runs the same request twice.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), path=require('path'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const APP=process.argv[3]||'../app/scene-and-say.html';
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const weekKey=t=>{ const d=new Date(t); d.setHours(12,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d.getTime()); };
const MODEL="claude-sonnet-5-5", RULESTART="You sort an English learner's mistakes by the grammar rule";
const mcHash=t=>{ let h=5381; t=String(t); for(let i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return t.length+"-"+h.toString(36); };
const words=s=>(String(s).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g)||[]).length;
const TXT=(n,tag)=>[tag+"a",tag+"b",tag+"c"].concat(Array.from({length:Math.max(0,n-3)},(_,i)=>"w"+i)).join(" ")+".";
const IT=(label,original,fixed)=>({original,fixed:fixed||original+" (fixed)",label,labelAsked:"",real:true,zh:"no",zhWhy:"",why:"Because.",inText:true});
const REC=(at,text,items)=>({kind:"story",at,doneAt:at,test:false,version:"v52",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{},
  mistakes:{v:2,at:at+1000,of:mcHash(text.trim()),line:"writing",words:words(text),version:"v52",asked:MODEL,model:MODEL,tier:"default",items}});
const SEED=(byDay,extra)=>{ const db={}, counts={};
  for(const day in byDay){ db[P+"history/"+day]={day,part:1,records:byDay[day]}; const rs=Object.values(byDay[day]), w={writing:0,conversation:0,short:0};
    rs.forEach(r=>{ w.writing+=words(r.you); });
    counts[day]={n:rs.length,t:0,m:rs.length,u:0,w}; }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
const QUIET={}; QUIET[P+"meta/anchors"]={check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]};
const block=(f,a0,b0)=>{ const s=fs.readFileSync(f,'utf8'), a=s.indexOf(a0), b=s.indexOf(b0); return a>=0&&b>a ? s.slice(a,b+b0.length) : ""; };
const LABELS8=["articles","prepositions","tense","verb_form","nouns","word_form","word_order","sentence_structure"];

/* Two stories, 600 words in all: articles ×12, tense ×8, prepositions ×5 (the top 3, 25 mistakes), nouns ×2, word choice ×6 */
const A=[IT("articles","discuss next plan","discuss the next plan"),IT("articles","a advice","some advice")].concat(Array.from({length:10},(_,i)=>IT("articles","art"+i)));
const R1=REC(DAY(2),TXT(300,"s1"),A.concat([IT("tense","I go yesterday","I went yesterday"),IT("tense","ten1"),IT("tense","ten2"),IT("tense","ten3"),IT("nouns","informations","information")],
  Array.from({length:6},(_,i)=>IT("word_choice","wc"+i))));
const R2=REC(DAY(1),TXT(300,"s2"),[IT("tense","ten4"),IT("tense","ten5"),IT("tense","ten6"),IT("tense","ten7"),IT("nouns","two report","two reports")].concat(Array.from({length:5},(_,i)=>IT("prepositions","pre"+i))));
const days=()=>({[ymd(R1.at)]:{R1:JSON.parse(JSON.stringify(R1))},[ymd(R2.at)]:{R2:JSON.parse(JSON.stringify(R2))}});
const PICK={"a advice":"a_uncount","art0":"a_uncount","art1":"the_extra","I go yesterday":"past_finished","ten1":"one_time","pre0":"word_takes"};

(async()=>{
  /* ---------- part 1: the rule table and the request (no browser) ---------- */
  const section0=(name,fn)=>{ console.log('— '+name+' —'); try{ fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const mc=block(APP,'/* MC:BEGIN','/* MC:END */'), pat=block(APP,'/* PAT:BEGIN','/* PAT:END */'), rule=block(APP,'/* RULE:BEGIN','/* RULE:END */');
  const C={}; vm.createContext(C);
  section0("The rule table", ()=>{
    ok("the rules are one block (RULE:BEGIN … RULE:END) with no database or screen in it", rule.length>2000 && !/docRef|document\.|\$\(|localStorage|SAMPLE/.test(rule));
    vm.runInContext(mc+pat+rule,C);
    ok("rules for exactly the 8 patterns SS practises ("+C.PAT_RULE_LABELS.join(",")+")", C.PAT_RULE_LABELS.join()===LABELS8.join());
    ok("…and none for spelling, word choice, collocation, register or other", ["spelling_punct","word_choice","collocation","register","other"].every(l=>!C.PAT_RULES[l] && C.ruleList(l).length===0));
    ok("each pattern has 2 to 5 rules, each with an id, a name and a one-line explanation", LABELS8.every(l=>{ const r=C.PAT_RULES[l]; return r.length>=2 && r.length<=5 && r.every(x=>x.id && x.name && x.tip && x.tip.length>10 && x.tip.indexOf("\n")<0); }));
    ok("ids are unique in each pattern, and none is called 'other'", LABELS8.every(l=>{ const ids=C.PAT_RULES[l].map(x=>x.id); return new Set(ids).size===ids.length && ids.indexOf("other")<0; }));
    ok("every list ends with 'other', which goes by the exact words", LABELS8.every(l=>{ const L=C.ruleList(l); return L[L.length-1].id==="other"; }) && /exact words/.test(C.RULE_OTHER.tip));
    ok("30 rules in all, as in the draft table", LABELS8.reduce((n,l)=>n+C.PAT_RULES[l].length,0)===30);
    ok("the draft's wording: a missing 'the', topic first", C.ruleOf("articles","the_missing").name==="A missing “the”" && C.ruleOf("sentence_structure","topic_first").tip==="This problem, we need to fix it → We need to fix this problem.");
  });
  section0("Your top 3", ()=>{
    const res={lines:{writing:{words:600,labels:{articles:5,tense:5,word_choice:9,prepositions:2,nouns:1}},conversation:{words:520,labels:{prepositions:4}},short:{words:100,labels:{word_order:20}}}};
    ok("the 3 most frequent of the 8, over the lines with 500+ words ("+C.patTop3(res,500).join(",")+")", C.patTop3(res,500).join()==="prepositions,articles,tense");
    ok("a tie goes to the label list's order (articles before tense)", C.patTop3({lines:{writing:{words:900,labels:{tense:3,articles:3}}}},500).join()==="articles,tense");
    ok("word choice never counts, however frequent", C.patTop3(res,500).indexOf("word_choice")<0);
    ok("a line under 500 words doesn't count (word order)", C.patTop3(res,500).indexOf("word_order")<0);
    ok("nothing counted yet: no top 3", C.patTop3({lines:{writing:{words:300,labels:{tense:4}}}},500).length===0 && C.patTop3(null,500).length===0);
  });
  section0("The request and the answer", ()=>{
    const its=[{label:"articles",original:"discuss next plan",fixed:"discuss the next plan",why:"Known plan."},{label:"tense",original:"I go yesterday",fixed:"I went yesterday",why:""},{label:"articles",original:"a advice",fixed:"some advice",why:""}];
    const pr=C.rulePrompt(its);
    ok("it starts with what it is for and asks for JSON only", pr.startsWith(RULESTART) && pr.includes("Reply with ONLY a JSON object."));
    ok("it lists the rules of the patterns in the batch, each once, with 'other'", (pr.match(/^articles:$/mg)||[]).length===1 && pr.includes("  the_missing: A missing \"the\" — Use the when") && pr.includes("  past_finished: ") && (pr.match(/^  other: /mg)||[]).length===2);
    ok("…and not the others", !/^nouns:$/m.test(pr) && !/^prepositions:$/m.test(pr));
    ok("each mistake: its number, pattern, words, fix and why", pr.includes('1. [articles] "discuss next plan" -> "discuss the next plan" (why: Known plan.)') && pr.includes('2. [tense] "I go yesterday" -> "I went yesterday"\n'));
    ok("it says: one rule from that pattern's own list, 'other' when none fits", pr.includes("pick the ONE rule from THAT pattern's list") && pr.includes("Never pick a rule from another pattern's list."));
    const got=C.ruleClean({picks:[{n:1,rule:"the_missing"},{n:2,rule:"the_missing"},{n:3,rule:"a_unknown"}]},its);
    ok("the answer, cleaned: a rule from another pattern or an unknown one becomes 'other'", JSON.stringify(got)===JSON.stringify(["the_missing","other","other"]));
    ok("a missing answer stays empty (asked again later); no 'n' goes by order", JSON.stringify(C.ruleClean({picks:[{rule:"the_missing"}]},its))===JSON.stringify(["the_missing",null,null]) && JSON.stringify(C.ruleClean(null,its))===JSON.stringify([null,null,null]));
  });

  /* ---------- part 2: the page ---------- */
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls,keep)=>{ const u='file://'+process.cwd()+'/'+MOCKFILE;
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls,keep])=>{ if(!keep){ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); } for(const k in ls||{}) localStorage.setItem(k,ls[k]); },[db||{},ls||{},!!keep]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const sec=ln=>'#pat-host .patsec[data-line="'+ln+'"]';
  const openPat=async()=>{ await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3); };
  const bar=async(label)=>{ await p.click(sec("writing")+' .pat-bar[data-label="'+label+'"]'); await p.waitForTimeout(200); };
  const calls=()=>p.evaluate(()=>window.__ruleCalls||[]);
  const rules=async()=>(await dbAll())[P+"meta/rules"];

  await section("Claude picks the rules for your top 3, 20 at a time", async()=>{
    await start(SEED(days(),Object.assign({},QUIET)),{"__rulePick":JSON.stringify(PICK)});
    ok("opening SS asks nothing yet", (await calls()).length===0);
    await openPat();
    await until(async()=>{ const r=await rules(); return r && Object.keys(r.picks).length===25; },8000);
    const cs=await calls(), r=await rules();
    ok("two requests: 20 mistakes, then 5 ("+cs.map(c=>(c.prompt.match(/^\d+\. \[/mg)||[]).length).join(", ")+")", cs.length===2 && (cs[0].prompt.match(/^\d+\. \[/mg)||[]).length===20 && (cs[1].prompt.match(/^\d+\. \[/mg)||[]).length===5);
    ok("only your top 3 (articles, tense, prepositions): not nouns, not word choice", cs.every(c=>!/\[(nouns|word_choice)\]/.test(c.prompt)) && cs.some(c=>/\[prepositions\]/.test(c.prompt)));
    ok("the mistake check's model, uncached", cs.every(c=>c.opts.model===MODEL && c.opts.cache===false));
    ok("the newest practice first (its prepositions are in the first request)", /\[prepositions\] "pre0"/.test(cs[0].prompt));
    const pk=r.picks, k0=Object.keys(pk).find(k=>k.startsWith("R1#") && pk[k].o==="a advice");
    ok("meta/rules: one pick per mistake, keyed by practice and place ("+Object.keys(pk).slice(0,2).join(", ")+")", r.v===1 && Object.keys(pk).length===25 && Object.keys(pk).every(k=>/^R[12]#\d+$/.test(k)));
    ok("…each with the rule, the words, the model and when", !!k0 && k0==="R1#1" && pk[k0].r==="a_uncount" && pk[k0].model===MODEL && pk[k0].at>=NOW && pk["R1#0"].r==="the_missing" && pk["R1#0"].o==="discuss next plan");
    ok("your practice records are untouched", JSON.stringify((await dbAll())[P+"history/"+ymd(R1.at)].records.R1)===JSON.stringify(R1) && JSON.stringify((await dbAll())[P+"history/"+ymd(R2.at)].records.R2)===JSON.stringify(R2));
    ok("meta/patterns keeps your top 3", JSON.stringify((await dbAll())[P+"meta/patterns"].top3)==='["articles","tense","prepositions"]');
  });

  await section("Patterns groups an open bar by rule, each with its explanation", async()=>{
    await bar("articles");
    const heads=await p.$$eval(sec("writing")+' .pat-items .pat-rule',xs=>xs.map(x=>x.getAttribute('data-rule')+":"+x.querySelector('.pat-rule-n').textContent));
    ok("the rules with the most mistakes first ("+heads.join(" | ")+")", heads.join(" | ")==="the_missing:9 | a_uncount:2 | the_extra:1");
    ok("the note says the rules are still being checked", (await p.textContent(sec("writing")+' .pat-items .pat-rulenote'))==="Rules picked by Claude, still being checked.");
    const tip=await p.$eval(sec("writing")+' .pat-rule[data-rule="a_uncount"]',x=>x.nextElementSibling.textContent);
    ok("each rule has its name and its one-line explanation", (await p.textContent(sec("writing")+' .pat-rule[data-rule="a_uncount"] b'))==="“a” with a noun you can't count" && tip==="No a/an before advice, progress, information, feedback, equipment: some advice.");
    const under=await p.$eval(sec("writing")+' .pat-rule[data-rule="a_uncount"]',x=>{ const out=[]; let n=x.nextElementSibling.nextElementSibling; while(n&&n.classList.contains('pat-item')){ out.push(n.querySelector('s').textContent); n=n.nextElementSibling; } return out.join(","); });
    ok("its mistakes are under it ("+under+")", under.split(",").sort().join()==="a advice,art0");
    await bar("articles"); await bar("tense");
    ok("tense: grouped too", (await p.$$eval(sec("writing")+' .pat-items .pat-rule',xs=>xs.map(x=>x.getAttribute('data-rule')))).join()==="past_finished,one_time");
    await bar("tense"); await bar("nouns");
    ok("nouns (not in your top 3): the plain list, no note", !(await p.$(sec("writing")+' .pat-items .pat-rule')) && !(await p.$(sec("writing")+' .pat-items .pat-rulenote')) && (await p.$$(sec("writing")+' .pat-items .pat-item')).length===2);
    await bar("nouns"); await bar("word_choice");
    ok("word choice: no rules, the Pin this list as before", !(await p.$(sec("writing")+' .pat-items .pat-rule')) && (await p.$$(sec("writing")+' .pat-items .pat-pin')).length===6);
  });

  await section("Asked only once; a practice marked again is asked again", async()=>{
    await start(null,{},true); await openPat(); await p.waitForTimeout(800);
    ok("a new visit: nothing to ask", (await calls()).length===0);
    /* R2 was marked again since: its first mistake now has other words, so its old pick doesn't count */
    await p.evaluate(([P,d2])=>{ const db=JSON.parse(localStorage.getItem('__mockdb')); db[P+"history/"+d2].records.R2.mistakes.items[0].original="ten4 again"; localStorage.setItem('__mockdb',JSON.stringify(db)); },[P,ymd(R2.at)]);
    await start(null,{},true); await openPat();
    await until(async()=>(await calls()).length===1);
    await p.waitForTimeout(400);
    const cs=await calls();
    ok("one request, for that one mistake only", cs.length===1 && (cs[0].prompt.match(/^\d+\. \[/mg)||[]).length===1 && cs[0].prompt.includes('[tense] "ten4 again"'));
    ok("its pick now has the new words", (await rules()).picks["R2#0"].o==="ten4 again" && Object.keys((await rules()).picks).length===25);
  });

  await section("At most 3 requests per visit; the rest wait for the next", async()=>{
    const many=Array.from({length:70},(_,i)=>IT("articles","many"+i)), RM=REC(DAY(1),TXT(600,"m"),many);
    await start(SEED({[ymd(RM.at)]:{RM}},Object.assign({},QUIET)));
    await openPat();
    await until(async()=>{ const r=await rules(); return r && Object.keys(r.picks).length===60; },8000);
    await p.waitForTimeout(600);
    ok("3 requests, 60 picks", (await calls()).length===3 && Object.keys((await rules()).picks).length===60);
    await start(null,{},true); await openPat();
    await until(async()=>{ const r=await rules(); return r && Object.keys(r.picks).length===70; },8000);
    ok("the next visit picks the last 10", (await calls()).length===1 && Object.keys((await rules()).picks).length===70);
  });

  await section("When the request fails: nothing saved, the plain list, and it stops after two", async()=>{
    await start(SEED(days(),Object.assign({},QUIET)),{"__ruleFail":"1"});
    await openPat(); await p.waitForTimeout(1200);
    await bar("articles");
    ok("no meta/rules", !(await rules()));
    ok("the plain list (no rule groups, no note)", !(await p.$(sec("writing")+' .pat-items .pat-rule')) && (await p.$$(sec("writing")+' .pat-items .pat-item')).length===12);
    await p.click('#nav-practice'); await p.waitForTimeout(150); await openPat(); await p.waitForTimeout(600);
    await p.click('#nav-practice'); await p.waitForTimeout(150); await openPat(); await p.waitForTimeout(600);
    ok("two failures, then no more asking on this visit ("+(await calls()).length+")", (await calls()).length===2);
  });

  await section("Back up keeps the picks; Restore merges them", async()=>{
    const mine={v:1,picks:{"R1#0":{r:"a_the_swap",o:"discuss next plan",model:MODEL,at:NOW-D},"X#1":{r:"time",o:"x",model:MODEL,at:NOW-D}}};
    await start(SEED(days(),Object.assign({},QUIET,{[P+"meta/rules"]:mine})));
    await p.click('#btn-backup'); await p.waitForTimeout(800);
    const dl=await p.evaluate(()=>(window.__downloads||[]).slice(-1)[0]);
    const bk=dl?JSON.parse(dl.data):{data:{}};
    ok("the backup holds meta/rules", !!bk.data.meta && JSON.stringify(bk.data.meta.rules)===JSON.stringify(mine));
    await start(SEED({},Object.assign({},QUIET)));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    ok("restored into an account without picks: they come back", JSON.stringify((await rules()).picks)===JSON.stringify(mine.picks));
    const here={v:1,picks:{"R1#0":{r:"the_missing",o:"discuss next plan",model:MODEL,at:NOW},"Y#2":{r:"place",o:"y",model:MODEL,at:NOW}}};
    await start(SEED({},Object.assign({},QUIET,{[P+"meta/rules"]:here})));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    const r=(await rules()).picks;
    ok("restored into an account with picks: both kept, and a pick that is here stays", Object.keys(r).sort().join()==="R1#0,X#1,Y#2" && r["R1#0"].r==="the_missing");
  });

  await section("A public copy (MC_ON false) asks for no rules", async()=>{
    const off=path.join(path.dirname(path.resolve(MOCKFILE)),'preview-mock.ruleoff.html');
    fs.writeFileSync(off,fs.readFileSync(MOCKFILE,'utf8').replace("var MC_ON=true;","var MC_ON=false;"));
    await p.goto('about:blank'); await p.goto('file://'+off);
    await p.evaluate(([d])=>{ localStorage.clear(); localStorage.setItem('__mockdb',JSON.stringify(d)); },[SEED(days(),Object.assign({},QUIET))]);
    await p.goto('file://'+off+'#db'); await p.reload(); await p.waitForTimeout(1200);
    ok("no rule request and no meta/rules", (await calls()).length===0 && !(await rules()));
    fs.unlinkSync(off);
  });

  ok("no page errors so far: "+errs.join(" | ").slice(0,200), errs.length===0);
  await p.close();

  /* part 3 (the rule trial page) is a research tool kept in the private repo, so it is left out of this public copy. */
  await b.close();
})();
