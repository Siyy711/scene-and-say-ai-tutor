// v53 (M7 "Practise your own mistakes", slice C, plan of 3 Nov, Siyy's "Go"): your pattern at the end of a Spot it round.
// When one of your top 3 patterns is due, the round ends with it, under "Your pattern" (no label before you answer):
// a new situation built around one of your old mistakes for one rule. 3 steps: no cue, the hint ("Watch your articles"),
// the bridge (where it went wrong, your old sentence, the rule). The result is right, the same mistake, or dodged; other
// mistakes show as a note. Every try is a practice (kind spot, task.pattern) with its mistake check. The whole pattern
// rests: right with no cue 2, 7, then 14 days; with the hint 2; the bridge 1. A newer mistake by a rule it practised (or
// the exact words of an "other" one) wakes it up at once. meta/drills holds it all; Practice counts due patterns.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), path=require('path');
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
const REC=(at,text,items)=>Object.assign({kind:"story",at,doneAt:at,test:false,version:"v52",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{}},
  items ? {mistakes:{v:2,at:at+1000,of:mcHash(text.trim()),line:"writing",words:words(text),version:"v52",asked:MODEL,model:MODEL,tier:"default",items}} : {});
const SEED=(recs,extra)=>{ const db={}, counts={};
  for(const rid in recs){ const r=recs[rid], day=ymd(r.at); db[P+"history/"+day]=db[P+"history/"+day]||{day,part:1,records:{}}; db[P+"history/"+day].records[rid]=r; }
  for(const k in db){ const rs=Object.values(db[k].records), w={writing:0,conversation:0,short:0}; rs.forEach(r=>{ w.writing+=words(r.you); });
    counts[db[k].day]={n:rs.length,t:0,m:rs.filter(r=>r.mistakes).length,u:rs.filter(r=>!r.mistakes).length,w}; }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
const QUIET={[P+"meta/anchors"]:{check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]}};
const W=(id,term)=>({[P+"terms/"+id]:{createdAt:NOW-5*D,term,kind:"word",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:""}});
const FILL=Array.from({length:520},(_,i)=>"w"+i).join(" ");
/* one story of 540+ words: articles ×4 (the_missing ×3, a_uncount ×1), tense ×2, prepositions ×1 → your top 3 */
const T1="We will discuss next plan tomorrow. I have a advice for you. Yesterday I go to office early. I will send report later. Last week we meet the team. We talk at Monday. "+FILL+".";
const ITEMS=[IT("articles","discuss next plan","discuss the next plan"),IT("articles","a advice","some advice"),IT("tense","I go","I went"),IT("articles","go to office","go to the office"),
  IT("articles","send report","send the report"),IT("tense","we meet","we met"),IT("prepositions","at Monday","on Monday")];
const RULE_OF=["the_missing","a_uncount","past_finished","the_missing","the_missing","past_finished","time"];
const R1=REC(DAY(6),T1,ITEMS);
const PICKS=()=>{ const p={}; ITEMS.forEach((it,i)=>{ p["R1#"+i]={r:RULE_OF[i],o:it.original,model:MODEL,at:DAY(6)}; }); return {[P+"meta/rules"]:{v:1,picks:p}}; };
const TOP3={[P+"meta/patterns"]:{at:NOW-D,check:{v:2,model:MODEL},lines:{writing:{words:words(T1),n:1,top:{label:"articles",per100:0.7}},conversation:{words:0,n:0,top:null},short:{words:0,n:0,top:null}},cand:{writing:null,conversation:null,short:null},top3:["articles","tense","prepositions"]}};
/* a pattern's schedule: entries [stage, days ago, result, rule] */
const DR=(...es)=>{ const h=es.map(([stage,ago,result,rule,extra])=>Object.assign({at:NOW-ago*D,stage,result:result||"right",rule:rule||""},extra||{})); const l=h[h.length-1]; return {spot:{last:l.stage,at:l.at,history:h}}; };
const DRILLS=pats=>({[P+"meta/drills"]:{v:1,pats}});
const base=extra=>SEED({R1:JSON.parse(JSON.stringify(R1))},Object.assign({},QUIET,PICKS(),TOP3,W("tq","quorum"),W("tl","ledger"),extra||{}));

(async()=>{
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls,file)=>{ const u='file://'+(file||(process.cwd()+'/'+MOCKFILE));
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls])=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); for(const k in ls||{}) localStorage.setItem(k,ls[k]); },[db||{},ls||{}]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(800); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const drills=async()=>(await dbAll())[P+"meta/drills"];
  const board=async()=>(await p.$eval('#spotdue',x=>x.hidden?"":x.textContent).catch(()=>""));
  const prompts=()=>p.evaluate(()=>window.__prompts);
  const patSit=async()=>(await prompts()).filter(s=>s.includes("SPOT IT — PATTERN.")).slice(-1)[0]||"";
  const patChecks=async()=>(await prompts()).filter(s=>s.includes("SPOT IT — PATTERN CHECK."));
  const recs=async()=>{ const d=await dbAll(), out=[]; for(const k in d) if(k.startsWith(P+"history/")) for(const rid in d[k].records) out.push(Object.assign({rid},d[k].records[rid])); return out; };
  /* a round of n words; each word answered right at once, so the round reaches what comes after the words */
  const round=async(n)=>{ await p.click('#nav-words'); await p.waitForTimeout(150); await p.click('#spot-open'); await p.click('#spot-n .chip >> text='+n); await p.click('#spot-start');
    await until(async()=>await p.$('#spot-sit')); };
  /* the round's words (n), each answered right at once */
  const wordsDone=async(n)=>{ for(let k=0;k<(n||1);k++){ await until(async()=>await p.$('#spot-reply'));
      await p.fill('#spot-reply','quorum ledger'); await p.click('#spot-check'); await until(async()=>await p.$('#spot-next')); await p.click('#spot-next'); await p.waitForTimeout(300); } };
  const answer=async(reply)=>{ await p.fill('#spot-reply',reply); await p.click('#spot-check'); await p.waitForTimeout(400); };

  await section("Practice counts due patterns, a number only", async()=>{
    await start(base());
    ok("two new words and your 3 patterns, none practised yet ("+(await board())+")", /Spot it: 2 new · 3 patterns/.test(await board()));
  });

  await section("A round of words, then your pattern", async()=>{
    await p.click('#nav-words'); await p.waitForTimeout(150); await p.click('#spot-open');
    ok("the setup page still says nothing about what's coming (the v15 rule)", !/pattern/i.test(await p.textContent('#v-spot')) && (await p.textContent('#spot-due')).includes("due come first"));
    await p.click('#spot-n .chip >> text=1'); await p.click('#spot-start'); await until(async()=>await p.$('#spot-sit'));
    ok("the round has 2 items: 1 word, then the pattern", /Spot it · 1 of 2/.test(await p.textContent('.spotcard .eyebrow')) && !(await p.$('#pat-card')));
    await wordsDone();
    await until(async()=>await p.$('#pat-card'));
    ok("the last item is your pattern, with no cue", /Spot it · 2 of 2 · no cue/.test(await p.textContent('#pat-card .eyebrow')));
    ok("under the heading 'Your pattern'", (await p.textContent('#pat-head'))==="Your pattern");
    const card=await p.textContent('#pat-card');
    ok("no label, rule or hint before you answer", !/article|Articles|“the”|Watch your|determiner/i.test(card) && !(await p.$('#spot-hint')));
    const sp=await patSit();
    ok("its request: articles first (all new, top-3 order), the most frequent rule (a missing “the”)", sp.includes('THE RULE TO PRACTISE: A missing "the" — Use the when you both know which one'));
    ok("…built around one of your old mistakes for that rule, with your sentence", sp.includes('ONE OF THEIR OLD MISTAKES: they wrote "discuss next plan"; better: "discuss the next plan". Their sentence: "We will discuss next plan tomorrow."'));
    ok("…never naming the pattern, in a work setting", !/articles|Articles and determiners/.test(sp) && /SETTING to use: (a work meeting|an email or chat message at work|a call with a client or supplier|a one-to-one with your manager)\n/.test(sp));
    ok("…the scene must need the structure, and is checked first", sp.includes("A natural reply MUST use the structure of THE RULE") && sp.includes('"needsIt"') && sp.includes("Never name the rule, the grammar point or the mistake"));
  });

  await section("The 3 steps: no cue, the hint, the bridge", async()=>{
    await answer("We sent same report.");
    ok("the same mistake: on to the hint", /· hint/.test(await p.textContent('#pat-card .eyebrow')) && (await p.textContent('#spot-hint'))==="HintWatch your articles: a, an, the.");
    ok("…saying why, without Claude's words", (await p.textContent('.spot-miss'))==="Not quite: the same kind of mistake. Here's a hint." && !/Check this spot/.test(await p.textContent('#pat-card')));
    const c1=(await patChecks())[0]||"";
    ok("the check knows the pattern, the rule, your old mistake and the step", c1.includes("THE PATTERN: Articles and determiners — ") && c1.includes('THE RULE: A missing "the"') && c1.includes('THEIR OLD MISTAKE: "discuss next plan" -> "discuss the next plan"') && c1.includes("STEP: nocue") && c1.includes("one of: the_missing, a_missing, a_uncount, the_extra, a_the_swap, other"));
    /* v55 (Siyy, 3 Nov): two clean sentences with a full stop were marked "wrote around it" for the comma rule */
    ok("the check calls it dodged only when the reply has no place for the mistake (v55)", c1.includes('"dodged" ONLY if the reply has no place where this kind of mistake could happen') && !c1.includes("writes around the structure"));
    ok("…and a right answer that looks like nothing (a full stop, a word left out) is right, not dodged", c1.includes('done in ANY correct way, is "right", not "dodged"') && c1.includes("a full stop between two sentences instead of a comma") && c1.includes('no "the" for things in general'));
    await answer("I dodge it.");
    ok("wrote around it: on to the bridge", /· bridge/.test(await p.textContent('#pat-card .eyebrow')) && (await p.textContent('.spot-miss'))==="You wrote around it, so it wasn't tested. Here's the rule.");
    ok("the bridge shows the pattern and the rule, with its explanation", (await p.textContent('#spot-bridge .spot-word'))==="Articles and determiners · A missing “the”" && (await p.textContent('#pat-ruletip')).startsWith("Use the when you both know which one"));
    ok("…where you wrote around it", (await p.textContent('#pat-where'))==="You wrote around it: “I dodge it.”");
    ok("…and your old sentence with its fix", (await p.textContent('#pat-old'))==="Before, you wrote: “We will discuss next plan tomorrow.” discuss next plan → discuss the next plan");
    await answer("We sent the report, also late.");
    ok("the bridge try: done, with the label shown now", (await p.textContent('#spot-result h3'))==="Bridge done" && (await p.textContent('#pat-reveal'))==="Your pattern: Articles and determiners · A missing “the”");
    ok("…the result: right this time", (await p.textContent('#pat-outcome'))==="Right this time.");
    ok("…other mistakes as a note, and a model reply", (await p.textContent('#pat-others'))==="Also worth fixing: also → as well" && !!(await p.$('#spot-model')));
    await until(async()=>{ const d=await drills(); return d && d.pats.articles; });
    const d=(await drills()).pats.articles, e=d.spot.history[0];
    ok("meta/drills: the pattern rests from the bridge, with the try", d.spot.last==="bridge" && d.spot.history.length===1 && e.stage==="bridge" && e.result==="right" && e.rule==="the_missing" && e.old==="discuss next plan" && e.oldKey==="discuss next plan → discuss th next plan" && /manager asks/.test(e.sit));
    ok("…and the rule's turn", d.turns && d.turns.the_missing>=NOW && Object.keys(d.turns).length===1);
    const rs=(await recs()).filter(r=>r.task&&r.task.pattern);
    ok("every try is a practice: 3 tries, kind spot, with the pattern, the rule and the step ("+rs.map(r=>r.task.stage).join(",")+")", rs.length===3 && rs.every(r=>r.kind==="spot" && r.task.pattern==="articles" && r.task.rule==="the_missing") && rs.map(r=>r.task.stage).sort().join()==="bridge,hint,nocue");
    ok("…pass only when right; the hint try keeps the hint you saw", rs.filter(r=>r.pass).length===1 && rs.find(r=>r.task.stage==="hint").task.hint==="Watch your articles: a, an, the.");
    await until(async()=>(await recs()).filter(r=>r.task&&r.task.pattern&&r.mistakes).length===3,8000);
    ok("…each gets its mistake check, counted in Short answers", (await recs()).filter(r=>r.task&&r.task.pattern).every(r=>r.mistakes && r.mistakes.line==="short"));
    await p.click('#spot-next'); await p.waitForTimeout(300);
    const row=await p.$$eval('#spot-summary .spot-sumrow',xs=>xs.map(x=>x.textContent));
    ok("the round's summary lists the pattern and when it comes back ("+row.join(" | ")+")", row.length===2 && row[1]==="Your pattern: Articles and determinersright with the rule — back tomorrow");
    ok("Practice now counts 2 patterns (articles rests)", /2 patterns/.test(await board()) || /2 patterns/.test(await p.evaluate(()=>document.getElementById('spotdue').textContent)));
  });

  await section("Rest gaps: 2, 7, 14 days with no cue; 2 with the hint; 1 with the bridge", async()=>{
    await start(base(DRILLS({articles:DR(["nocue",10],["nocue",5]), tense:DR(["hint",3]), prepositions:DR(["nocue",1])})));
    ok("2 right in a row 5 days ago (7) and no cue yesterday (2): resting; the hint 3 days ago (2): due → 1 pattern", /· 1 pattern$/.test(await board()) || /new · 1 pattern/.test(await board()));
    await start(base(DRILLS({articles:DR(["nocue",20],["nocue",8]), tense:DR(["hint",1]), prepositions:DR(["nocue",3])})));
    ok("2 in a row 8 days ago and no cue 3 days ago: due; the hint yesterday: resting → 2 patterns", /2 patterns/.test(await board()));
    await start(base(DRILLS({articles:DR(["nocue",40],["nocue",30],["nocue",10]), tense:DR(["bridge",1,"same"]), prepositions:DR(["nocue",40],["nocue",30],["nocue",15])})));
    ok("3 in a row: 14 days (10 ago resting, 15 ago due); the bridge yesterday: due → 2 patterns", /2 patterns/.test(await board()));
    await start(base(DRILLS({articles:DR(["nocue",1]), tense:DR(["nocue",1]), prepositions:DR(["hint",1])})));
    ok("all resting: no pattern on Practice", !/pattern/.test(await board()));
    await round(1); await wordsDone(); await until(async()=>await p.$('#spot-summary'));
    ok("…and the round is the word only", !(await p.$('#pat-card')) && (await p.$$('#spot-summary .spot-sumrow')).length===1 && !(await patSit()));
  });

  await section("The longest-waiting pattern first; the rules take turns", async()=>{
    await start(base(DRILLS({articles:DR(["bridge",3,"same","the_missing"]), tense:DR(["hint",5,"right","past_finished"]), prepositions:DR(["nocue",1,"right","time"])})));
    await round(1); await wordsDone(); await until(async()=>await p.$('#pat-card'));
    ok("tense has waited longest (due 3 days ago, articles 2): tense comes", (await patSit()).includes('THE RULE TO PRACTISE: Past simple for a finished time'));
    const at=Object.assign(DR(["bridge",3,"same","the_missing"]),{turns:{the_missing:NOW-3*D}});
    await start(base(DRILLS({articles:at, tense:DR(["nocue",1,"right","past_finished"]), prepositions:DR(["nocue",1,"right","time"])})));
    await round(1); await wordsDone(); await until(async()=>await p.$('#pat-card'));
    ok("articles had “a missing the” last time: now “a with a noun you can't count”, with that old mistake", (await patSit()).includes("THE RULE TO PRACTISE: \"a\" with a noun you can't count") && (await patSit()).includes('they wrote "a advice"'));
  });

  await section("No top 3 yet: no pattern, nothing extra read", async()=>{
    const small=REC(DAY(2),"I go to office.",[IT("articles","go to office","go to the office")]);
    await start(SEED({S1:small},Object.assign({},QUIET,W("tq","quorum"))));
    ok("no pattern on Practice", !/pattern/.test(await board()));
    await round(1); await wordsDone(); await until(async()=>await p.$('#spot-summary'));
    ok("a round of the word only, and no rule request", !(await patSit()) && (await p.evaluate(()=>(window.__ruleCalls||[]).length))===0);
  });

  /* a newer story, still waiting for its mistake check: the stand-in marks it, with the mistakes given here */
  const wakeStart=async(text,extra,pick,pats)=>{
    const R2=REC(NOW-3600000,text,null), db=base(DRILLS(pats)); const d2=ymd(R2.at);
    db[P+"history/"+d2]=db[P+"history/"+d2]||{day:d2,part:1,records:{}}; db[P+"history/"+d2].records.R2=R2;
    db[P+"meta/history"].counts[d2]={n:1,t:0,m:0,u:1,w:{writing:words(text),conversation:0,short:0}};
    await start(db,{"ss.mcPending":JSON.stringify([{rid:"R2",day:d2}]),"__mcLabel":"register","__mcExtra":JSON.stringify(extra),"__rulePick":JSON.stringify(pick)});
    await until(async()=>(await p.evaluate(()=>localStorage.getItem("ss.mcPending")))===null,8000);
    await until(async()=>(await p.evaluate(()=>(window.__ruleCalls||[]).length))>0,4000);
    await p.waitForTimeout(800);
  };
  const resting=()=>({articles:DR(["nocue",1,"right","the_missing"]), tense:DR(["nocue",1,"right","future"]), prepositions:DR(["nocue",1,"right","other",{oldKey:"on th end → in th end",old:"on the end"}])});

  await section("Wake-ups: a newer mistake by a rule the pattern practised", async()=>{
    await wakeStart("Today we sent a advice to them.",[IT("articles","a advice","some advice")],{"a advice":"a_uncount"},resting());
    ok("another rule (a with a noun you can't count): no wake-up, no pattern on Practice", !(await drills()).pats.articles.spot.resetAt && !/pattern/.test(await board()));
    ok("…and the older mistakes by “a missing the” (before the practice) never wake it", !(await drills()).pats.articles.wokeAt);
    await wakeStart("Today we sent report to them.",[IT("articles","sent report","sent the report")],{"sent report":"the_missing"},resting());
    const d=(await drills()).pats.articles;
    ok("the same rule: due at once, with the rule and the mistake that woke it", d.spot.resetAt>=NOW && d.wokeRule==="the_missing" && d.wokeBy.original==="sent report" && d.wokeBy.rid==="R2");
    ok("…its record stays", d.spot.history.length===1 && d.spot.last==="nocue");
    ok("Practice counts it", /1 pattern/.test(await board()));
    await round(1); await wordsDone(); await until(async()=>await p.$('#pat-card'));
    ok("the next round targets that rule with that mistake", (await patSit()).includes('THE RULE TO PRACTISE: A missing "the"') && (await patSit()).includes('they wrote "sent report"'));
    await answer("We sent the report.");
    await until(async()=>(await drills()).pats.articles.spot.history.length===2);
    const d2=(await drills()).pats.articles;
    ok("right with no cue: the streak starts again (2 days, not 7), as the word's reset does", d2.spot.last==="nocue" && d2.spot.history.length===2);
    await p.click('#spot-next'); await p.waitForTimeout(300);
    ok("…the summary says back in 2 days", (await p.$$eval('#spot-summary .spot-sumrow',xs=>xs.map(x=>x.textContent))).slice(-1)[0]==="Your pattern: Articles and determinersright, no cue — back in 2 days");
  });

  await section("Wake-ups: 'other' goes by the exact words", async()=>{
    await wakeStart("It was fine on the end.",[IT("prepositions","on the end","in the end")],{"on the end":"place"},resting());
    const d=(await drills()).pats.prepositions;
    ok("the same words as a practised 'other' mistake: due at once", d.spot.resetAt>=NOW && d.wokeRule==="other" && d.wokeBy.key==="on th end → in th end");
    await wakeStart("It was fine at the end.",[IT("prepositions","at the end","in the end")],{"at the end":"place"},resting());
    ok("other words: no wake-up", !(await drills()).pats.prepositions.spot.resetAt);
  });

  await section("When the situation can't be made", async()=>{
    await start(base(),{"__patFail":"1"});
    await round(1); await wordsDone();
    await until(async()=>await p.$('#spot-retry'));
    ok("the pattern says what went wrong and offers Try again", (await p.textContent('#spot-host')).includes("Something went wrong reaching Claude. Try again in a moment.") && !(await p.$('#pat-card')));
    await p.evaluate(()=>localStorage.removeItem("__patFail")); await p.click('#spot-retry');
    await until(async()=>await p.$('#pat-card'));
    ok("…and it works on the next try", !!(await p.$('#pat-card')));
  });

  await section("Back up keeps meta/drills; Restore merges it", async()=>{
    const mine={articles:DR(["bridge",2,"same","the_missing"]), tense:DR(["nocue",9,"right","past_finished"])};
    await start(base(DRILLS(mine)));
    await p.click('#nav-practice'); await p.waitForTimeout(150);
    await p.click('#btn-backup'); await p.waitForTimeout(800);
    const dl=await p.evaluate(()=>(window.__downloads||[]).slice(-1)[0]);
    const bk=dl?JSON.parse(dl.data):{data:{}};
    ok("the backup holds meta/drills", !!bk.data.meta && !!bk.data.meta.drills && JSON.stringify(bk.data.meta.drills.pats)===JSON.stringify(mine));
    await start(SEED({},Object.assign({},QUIET)));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    ok("restored into an account without it: it comes back", JSON.stringify((await drills()).pats)===JSON.stringify(mine));
    const here={articles:DR(["nocue",1,"right","the_missing"]), prepositions:DR(["hint",4,"right","time"])};
    await start(SEED({},Object.assign({},QUIET,DRILLS(here))));
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1500);
    const g=(await drills()).pats;
    ok("restored into an account with it: each pattern keeps the one practised last", Object.keys(g).sort().join()==="articles,prepositions,tense" && JSON.stringify(g.articles)===JSON.stringify(here.articles) && JSON.stringify(g.tense)===JSON.stringify(mine.tense));
  });

  await section("A public copy (MC_ON false): no pattern", async()=>{
    const off=path.join(path.dirname(path.resolve(MOCKFILE)),'preview-mock.drilloff.html');
    fs.writeFileSync(off,fs.readFileSync(MOCKFILE,'utf8').replace("var MC_ON=true;","var MC_ON=false;"));
    await start(base(),{},off);
    ok("no pattern on Practice", !/pattern/.test(await board()));
    await round(1); await wordsDone(); await until(async()=>await p.$('#spot-summary'));
    ok("…and a round of words only", !(await patSit()));
    fs.unlinkSync(off);
  });

  ok("no page errors: "+errs.join(" | ").slice(0,200), errs.length===0);
  await b.close();
})();
