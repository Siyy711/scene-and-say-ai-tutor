// v46 (M5 "Finer mistake labels", step 2): after every practice is kept, a separate mistake check asks Claude for every
// mistake in the learner's own words, with a finer label and a "from Chinese?" flag, and puts it on the same history
// entry as `mistakes`. The feedback the learner sees doesn't change. The check asks for one named model and records
// which model answered. A check that fails waits on this device and runs on the next visit.
// Part 1 runs the claude.ai stand-in (#db), part 2 the own-key page over http with a fake AI service.
// v47 (the native-pattern tag, plan of 29 Oct): the block learns version 3 (every "more natural" suggestion, with a clear
// bar, and a native tag on every item), but the app still asks version 2 until the trial and the friend check pass.
// The trial page can run either version. (Public copy: the trial page stays in the private repo, so its two sections are left out.)
// v48: version 4 adds three rules for the tag (pattern before fix, grammar-only fixes are "none", phrasal_verb needs a
// particle), because version 3's two runs disagreed; the trial page picks more texts.
const {chromium}=require(process.env.PW||'playwright');
const http=require('http'), fs=require('fs'), path=require('path'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html', OWNFILE=process.argv[3]||'preview-own.html';
const ssv=f=>(fs.readFileSync(f,'utf8').match(/var SS_VERSION="(v\d+)"/)||[])[1]||"";
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const TODAY=ymd(NOW);
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const short=t=>MON[new Date(t).getMonth()]+" "+new Date(t).getDate();
const MODEL="claude-sonnet-5-5";
const MCSTART="You check an English learner's own words for research";

const W=(term,extra)=>Object.assign({createdAt:NOW-30*D,term,kind:"phrase",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:"",register:{level:"neutral",domain:"everyday"}},extra||{});
const ATT=(n,at)=>({n,at,mode:"story",level:"B1",userText:"Practice "+n+" text.",strengths:["s"+n],corrections:[],highlights:[],modelStory:"Model "+n+".",nextTip:"Tip "+n+"."});
const CARD=(title,days)=>({createdAt:DAY(days[0]),updatedAt:DAY(days[days.length-1]),title,theme:"At Work",setting:"A Monday stand-up.",whatsHappening:"The build is late.",
  scene:{youAre:"the planner",partnerRole:"your manager",firstLine:"So, where are we?",visualDetails:[],usefulLanguage:[]},attempts:days.map((d,i)=>ATT(i+1,DAY(d)))});
const SET=(words)=>({createdAt:NOW-30*D,updatedAt:NOW-30*D,words,kind:"words",topic:"",source:"own",explain:{core:"core difference",uses:[]}});
const DONE={}; DONE[P+"meta/history"]={copied:{done:true,at:NOW-30*D,n:0}};   /* the one-time copy already ran */
const withDone=o=>Object.assign({},DONE,o);
/* the block between MC:BEGIN and MC:END */
const mcBlock=f=>{ const s=fs.readFileSync(f,'utf8'), a=s.indexOf('/* MC:BEGIN'), b=s.indexOf('/* MC:END */'); return a>=0&&b>a ? s.slice(a,b) : ""; };

(async()=>{
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  let p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls,file)=>{ const u='file://'+process.cwd()+'/'+(file||MOCKFILE);
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls])=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); for(const k in ls||{}) localStorage.setItem(k,ls[k]); localStorage.setItem('__mockdb',JSON.stringify(d||{})); },[db||{},ls||{}]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const entries=async()=>{ const d=await dbAll(), out=[]; for(const k in d) if(k.startsWith(P+"history/")) for(const rid in (d[k].records||{})) if(d[k].records[rid]) out.push(Object.assign({rid,doc:k.slice((P+"history/").length)},d[k].records[rid])); return out; };
  const meta=async()=>(await dbAll())[P+"meta/history"];
  const calls=()=>p.evaluate(()=>window.__mcCalls||[]);
  const line=()=>p.textContent('#hist-line');
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const theme=async(name)=>{ await p.click('#themegrid .theme:has-text("'+name+'")'); await p.waitForTimeout(500); };
  const tell=async(text)=>{ await p.fill('#story-text',text); await p.click('#btn-check'); await p.waitForTimeout(500); };
  const story=async(text)=>{ await theme("At Work"); await p.click('#scene-body .mode:has-text("Tell the story")'); await p.waitForTimeout(200); await tell(text); };
  const say=async(text)=>{ await p.fill('#chat-text',text); await p.click('#btn-send'); await p.waitForTimeout(400); };
  /* the entries once each has its check (n entries) */
  const checked=async(n,ms)=>until(async()=>{ const e=await entries(); return e.length===n && e.every(x=>x.mistakes) && e; },ms);
  /* the learner's words, as the check request sends them */
  const marked=c=>(c.prompt.split('"""')[1]||"");

  await section("Tell the story: one mistake check after the feedback, on the same entry", async()=>{
    await start(DONE);
    await story('It was raining and then the bus was late.');
    const es=await checked(1), e=es&&es[0]||{}, m=e.mistakes||{};
    ok("the entry gets its mistake check", !!es && !!e.mistakes);
    ok("…with the check's version (2), the line 'writing', the word count (9) and the page's version ("+ssv(MOCKFILE)+")", m.v===2 && m.line==="writing" && m.words===9 && m.version===ssv(MOCKFILE) && typeof m.of==="string" && m.of.length>3 && typeof m.at==="number");
    ok("it asked for "+MODEL+", and "+MODEL+" answered", m.asked===MODEL && m.model===MODEL && m.tier==="default");
    const c=await calls();
    ok("one request, for that model, never from the 5-minute replay", c.length===1 && c[0].opts.model===MODEL && c[0].opts.modelTier==="default" && c[0].opts.cache===false);
    ok("it marks only your words, and sends the scene as context", c.length===1 && marked(c[0])==="It was raining and then the bus was late." && /CONTEXT \(never mark this\):\nTITLE: The plumber's second visit/.test(c[0].prompt));
    const it=m.items||[];
    ok("a fix that changes nothing is dropped: 3 of the 4 items are kept", it.length===3 && it.every(x=>x.original!==x.fixed));
    ok("a mistake keeps your words, the fix, the label, the Chinese flag and why", it.length===3 && it[0].original==="It was raining" && it[0].fixed==="It was raining (fixed)" && it[0].label==="tense" && it[0].real===true && it[0].zh==="yes" && it[0].zhWhy==="中文不标时态" && it[0].inText===true);
    ok("a 'more natural' suggestion is kept, marked not real", it.length===3 && it[1].real===false && it[1].label==="word_choice");
    ok("version 2 stores no native tag, even though Claude sent one (no field = not checked)", it.length===3 && it.every(x=>!("native" in x) && !("nativeAsked" in x)));
    ok("…and the request is still version 2: at most 3 suggestions, no native tag", c.length===1 && /Also list at most 3 suggestions/.test(c[0].prompt) && !/native/i.test(c[0].prompt));
    ok("an unknown label becomes 'other' (what Claude said is kept), an unknown flag 'unsure', words not in your text are marked", it.length===3 && it[2].label==="other" && it[2].labelAsked==="pronouns" && it[2].zh==="unsure" && it[2].inText===false);
    ok("the feedback in the entry is untouched", e.claude && e.claude.modelStory==="The plumber came round again on Saturday." && e.claude.corrections.length===1 && e.you==="It was raining and then the bus was late.");
    ok("still one entry (the check rewrote it, didn't add one)", (await entries()).length===1);
    const mt=await until(async()=>{ const m=await meta(); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].m===1 && m; });
    ok("meta/history counts it: 1 practice, 1 checked", !!mt && mt.counts[TODAY].n===1);
    const want="Practice history: 1 practice since "+short(NOW)+" · 1 checked for mistakes.";
    ok("Your data: '"+want+"'", !!(await until(async()=>(await line())===want)));
    ok("nothing waits on this device", await p.evaluate(()=>localStorage.getItem('ss.mcPending'))===null);
  });

  await section("Write it (a written task): the task is context, your piece is marked", async()=>{
    await start(DONE,{"ss.acadField":"PhD in Philosophy"});
    await p.evaluate(()=>{ Math.random=()=>0.6; });
    await theme("Academic & Research");
    await p.click('#scene-body .mode:has-text("Write it")'); await p.waitForTimeout(200);
    await tell('This paper argue that responsibility gaps may be smaller than claimed.');
    const es=await checked(1), c=await calls();
    ok("checked, line 'writing'", !!es && es[0].kind==="task" && es[0].mistakes.line==="writing");
    ok("the request names the practice type and the task", c.length===1 && /PRACTICE TYPE: a written task/.test(c[0].prompt) && /THE TASK: Write the abstract/.test(c[0].prompt) && marked(c[0])==="This paper argue that responsibility gaps may be smaller than claimed.");
  });

  await section("Act it out: checked at the review and when you leave; only your lines are marked", async()=>{
    await start(DONE);
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Act it out")'); await p.waitForTimeout(200);
    await say('Hi, the sink is leaking again.');
    await say('Could you fix it today?');
    await p.waitForTimeout(400);
    ok("no check while the chat goes on", (await calls()).length===0);
    ok("…and the chat isn't counted as waiting", !/waiting for the mistake check/.test(await line()));
    await p.click('#btn-review'); await p.waitForTimeout(600);
    let es=await checked(1), c=await calls();
    ok("the review starts a check: the entry gets it, line 'conversation'", !!es && es[0].kind==="chat" && es[0].mistakes.line==="conversation" && es[0].mistakes.words===11);
    ok("only your lines are marked, numbered", c.length===1 && marked(c[0])==="[LEARNER 1] Hi, the sink is leaking again.\n[LEARNER 2] Could you fix it today?");
    ok("…the other side is only context", c.length===1 && /THE WHOLE CONVERSATION:\nTHEM: Morning! So it's leaking again, is it\?\n\[LEARNER 1\]/.test(c[0].prompt) && /THEM: Sure\./.test(c[0].prompt.split('"""')[0]));
    const first=es?es[0].mistakes.of:"";
    await say('Thanks, see you at ten.');
    await p.click('#nav-words'); await p.waitForTimeout(600);
    es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].mistakes && e[0].mistakes.of!==first && e; });
    c=await calls();
    ok("you said more, then left: a second check covers all your lines", !!es && c.length===2 && /\[LEARNER 3\] Thanks, see you at ten\./.test(marked(c[1])) && es[0].mistakes.words===16);
  });

  await section("Spot it and Compare: line 'short reply'", async()=>{
    await start(withDone({[P+"terms/tB"]:W("bolt",{meaning:"to add something to an existing system without redesigning it",example:"Existing factories do bolt AI onto old layouts."})}));
    await p.click('#nav-words'); await p.waitForTimeout(200); await p.click('#spot-open'); await p.click('#spot-n .chip >> text=1'); await p.click('#spot-start'); await p.waitForTimeout(600);
    await p.fill('#spot-reply','They just bolted AI onto the old system.'); await p.click('#spot-check'); await p.waitForTimeout(500);
    let es=await checked(1), c=await calls();
    ok("Spot it: checked, line 'short'", !!es && es[0].kind==="spot" && es[0].mistakes.line==="short");
    ok("…the word you were trying to use is context", c.length===1 && /THE LEARNER WAS TRYING TO USE: bolt/.test(c[0].prompt) && marked(c[0])==="They just bolted AI onto the old system.");
    await start(withDone({[P+"sets/s1"]:SET(["park","hold off on something"])}));
    await p.click('#nav-compare'); await p.waitForTimeout(200); await p.click('#cmp-round-open'); await p.click('#cr-n .chip >> text=1'); await p.click('#cr-start'); await p.waitForTimeout(600);
    const words=await p.$$eval('#cr-item .cr-word',xs=>xs.map(x=>x.textContent));
    const sits=await p.$$eval('#cr-item .cr-sit .spot-sit',xs=>xs.map(x=>x.textContent));
    for(let i=0;i<sits.length;i++){ const k=Number((sits[i].match(/case (\d+)/)||[])[1])-1; await p.fill('#cr-item .cr-sit[data-i="'+i+'"] .cr-reply','I think we should '+words[k]+' this one.'); }
    await p.click('#cr-check'); await p.waitForTimeout(500);
    es=await checked(1); c=await calls();
    ok("Compare: checked, line 'short'", !!es && es[0].kind==="compare" && es[0].mistakes.line==="short");
    ok("…each reply is marked, numbered; the situations are context", c.length===1 && /^\[REPLY 1\] I think we should .* this one\.\n\[REPLY 2\] I think we should .* this one\.$/.test(marked(c[0])) && /SITUATION 1: /.test(c[0].prompt));
  });

  await section("The same request at every level", async()=>{
    const ask=async(level)=>{ await start(DONE,{"ss.level":level}); await story('Yesterday I go to the office and discuss next plan.'); const es=await checked(1), c=await calls(); return {lvl:es&&es[0].task.level, prompt:c[0]&&c[0].prompt}; };
    const a1=await ask("A1"), c1=await ask("C1");
    ok("the practices ran at A1 and at C1", a1.lvl==="A1" && c1.lvl==="C1");
    ok("…and the two mistake-check requests are the same, word for word", !!a1.prompt && a1.prompt===c1.prompt && !/\b(A1|C1)\b/.test(a1.prompt));
  });

  await section("A check that fails waits on this device and runs on the next visit", async()=>{
    await start(DONE,{"__mcFail":"1"});
    await story('The meeting was moved to tomorrow.');
    await until(async()=>(await calls()).length===1);
    await p.waitForTimeout(500);
    let es=await entries();
    ok("the practice is kept, without a check", es.length===1 && !es[0].mistakes);
    const q=await p.evaluate(()=>JSON.parse(localStorage.getItem('ss.mcPending')||"[]"));
    ok("it waits on this device, under its entry's id", q.length===1 && q[0].rid===es[0].rid && q[0].day===TODAY);
    ok("Your data says so", /1 waiting for the mistake check\.$/.test(await line()));
    await p.evaluate(()=>localStorage.removeItem('__mcFail'));
    await p.reload(); await p.waitForTimeout(700);
    es=await checked(1);
    ok("next visit: the check runs and lands on the entry", !!es && es[0].mistakes.items.length===3 && (await calls()).length===1);
    ok("…nothing waits any more", !!(await until(async()=>await p.evaluate(()=>localStorage.getItem('ss.mcPending'))===null)) && !!(await until(async()=>/1 checked for mistakes\.$/.test(await line()))));
    await p.reload(); await p.waitForTimeout(900);
    ok("a later visit doesn't check it again", (await calls()).length===0);
  });

  await section("If the named model can't answer, the tier answers, and the entry says so", async()=>{
    await start(DONE,{"__mcNoModel":"1"});
    await story('I am agree with you.');
    const es=await checked(1), m=es&&es[0].mistakes||{};
    ok("asked "+MODEL+"; 'model' is empty, the tier is 'default'", m.asked===MODEL && m.model==="" && m.tier==="default" && (m.items||[]).length===3);
  });

  await section("Test mode: checked too, but stays a test run and isn't counted", async()=>{
    await start(DONE);
    await p.check('#test-mode'); await p.waitForTimeout(200);
    await story('Just trying it out.');
    const es=await checked(1);
    ok("the test run gets its check, still marked as a test", !!es && es[0].test===true && es[0].mistakes.items.length>0);
    const m=await until(async()=>{ const m=await meta(); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].t===1 && m; });
    ok("counted as a test run; not as checked", !!m && m.counts[TODAY].n===0 && !m.counts[TODAY].m);
    ok("Your data: '1 test run', nothing about mistakes", (await line())==="Practice history: 1 test run.");
  });

  await section("Older practices aren't checked (that's step 3, after your go)", async()=>{
    await start({[P+"cards/cA"]:CARD("Old card",[9,6])});
    const es=await until(async()=>{ const e=await entries(); return e.length===2 && e; },8000);
    await p.waitForTimeout(500);
    ok("the one-time copy brings in 2 old practices, with no check and no request", !!es && es.every(e=>e.before && !e.mistakes) && (await calls()).length===0);
  });

  await section("Back up and Restore keep the mistake check", async()=>{
    await start(DONE);
    await story('One story for the backup.');
    const es=await checked(1);
    await p.click('#nav-practice'); await p.waitForTimeout(200);
    await p.click('#btn-backup'); await p.waitForTimeout(800);
    const dl=await p.evaluate(()=>(window.__downloads||[]).slice(-1)[0]);
    const bk=dl?JSON.parse(dl.data):{data:{}};
    const recs=Object.values(bk.data.history||{}).reduce((a,d)=>a.concat(Object.values(d.records||{}).filter(Boolean)),[]);
    ok("the backup holds the entry with its check", recs.length===1 && !!es && JSON.stringify(recs[0].mistakes)===JSON.stringify(es[0].mistakes));
    await start(DONE);
    await p.setInputFiles('#data-file',{name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")}); await p.waitForTimeout(1200);
    const back=await entries();
    ok("restored into an empty account: the check comes back exactly", back.length===1 && !!es && JSON.stringify(back[0].mistakes)===JSON.stringify(es[0].mistakes));
    await p.waitForTimeout(500);
    ok("…and isn't asked for again", (await calls()).length===0);
  });

  await section("The feedback you see is exactly as before; the switch turns the check off", async()=>{
    const off=path.join(path.dirname(path.resolve(MOCKFILE)),'preview-mock.mcoff.html');
    const html=fs.readFileSync(MOCKFILE,'utf8');
    ok("the app has the switch, set to on here", html.includes("var MC_ON=true;"));
    fs.writeFileSync(off,html.replace("var MC_ON=true;","var MC_ON=false;"));
    const run=async(file)=>{ await start(DONE,null,file); await story('It was raining and then the bus was late.'); await until(async()=>(await entries()).length===1); await p.waitForTimeout(700);
      return {fb:await p.evaluate(()=>window.__prompts.filter(x=>x.indexOf("You check an English learner")<0)), out:await p.textContent('#story-out'), es:await entries(), c:(await calls()).length,
        line:await line(), q:await p.evaluate(()=>localStorage.getItem('ss.mcPending'))}; };
    const on=await run(), no=await run(path.basename(off));
    ok("the same requests for the scene and the feedback, word for word", on.fb.length>=2 && JSON.stringify(on.fb)===JSON.stringify(no.fb));
    ok("the same feedback on the page", on.out.length>50 && on.out===no.out);
    ok("on: one check; off: no check, no 'mistakes' field, nothing waiting", on.c===1 && !!on.es[0].mistakes && no.c===0 && !no.es[0].mistakes && no.q===null);
    ok("off: Your data says nothing about mistakes", no.line==="Practice history: 1 practice since "+short(NOW)+".");
    fs.unlinkSync(off);
  });

  await section("Versions 3 and 4 are ready in the block, but the app still asks version 2", async()=>{
    const html=fs.readFileSync('../app/scene-and-say.html','utf8'), cx={}; vm.createContext(cx); vm.runInContext(mcBlock('../app/scene-and-say.html'),cx);
    ok("the block's newest version is 4, with exactly four native patterns (collocation stays a label)", cx.MC_VERSION===4 && Array.isArray(cx.MC_NATIVE) && cx.MC_NATIVE.map(n=>n.id).join()==="phrasal_verb,sentence_frame,hedging,verb_not_noun");
    ok("the app asks version 2 through one switch, and stores that version", /var MC_ASK=2;/.test(html) && /mcPrompt\(inp,MC_ASK\)/.test(html) && /v:MC_ASK,/.test(html) && /mcClean\(a\.res,inp,MC_ASK\)/.test(html));
    const inp=cx.mcInput({kind:"story",task:{title:"Late bus"},you:"Yesterday I go to the office and discuss next plan."}), v3=cx.mcPrompt(inp,3), v2=cx.mcPrompt(inp,2);
    ok("version 3 asks for EVERY 'more natural' place, with the clear bar, and no cap", /Also list EVERY place where the English is correct but a fluent speaker would clearly say it differently\. The bar: most fluent speakers would change it; another way that is just as good does not count\./.test(v3) && !/at most 3/.test(v3));
    ok("…lists the four patterns and 'none', keeps collocation out, and leaves discourse markers for later", ["phrasal_verb","sentence_frame","hedging","verb_not_noun"].every(id=>v3.includes("- "+id+": ")) && v3.includes("- none: none of these.") && v3.includes("Collocation is a label, never a native pattern.") && /Do not tag discourse markers/.test(v3) && !/^- collocation/m.test((v3.split("NATIVE PATTERNS")[1]||"").split("\n\n")[0]));
    ok("…and every item gets a 'native' field", v3.includes('- "native": one native pattern id from the list, or "none".') && v3.includes('"real":true,"native":"..."'));
    ok("version 2 is the request the app sends: 'at most 3', no native tag", /Also list at most 3 suggestions/.test(v2) && !/native/i.test(v2));
    const v4=cx.mcPrompt(inp,4), RULES=["Decide the pattern from the learner's words first: which pattern would a fluent speaker use here? Then write the fix with that pattern.",
      "A fix that only changes grammar, spelling or punctuation (tense, articles, plurals, agreement, word order, punctuation) is always \"none\".",
      "phrasal_verb only when the fixed version adds or corrects a verb plus a particle (up, out, in, off, on, back, down, over, through)."];
    ok("version 4 adds the three tag rules; version 3 doesn't have them", RULES.every(r=>v4.includes(r)) && RULES.every(r=>!v3.includes(r)));
    ok("…version 4 is version 3 plus those rules, nothing else, and is the block's default", v4.split("\n").filter(l=>!RULES.some(r=>l.startsWith(r.slice(0,40)))).join("\n")===v3 && cx.mcPrompt(inp)===v4);
    const res={mistakes:[{original:"I go",fixed:"I went",label:"tense",native:"none"},{original:"discuss next plan",fixed:"talk about the next plan",label:"word_choice",real:false,native:"phrasal_verb"},
      {original:"next plan",fixed:"the next plan",label:"articles",native:"collocation"},{original:"the office",fixed:"work",label:"word_choice",real:false,native:"idiom"},{original:"Yesterday",fixed:"Yesterday,",label:"spelling_punct"}]};
    const c3=cx.mcClean(res,inp,3), c2=cx.mcClean(res,inp,2);
    ok("version 3 keeps a known pattern and 'none'", c3.length===5 && c3[0].native==="none" && c3[0].nativeAsked==="" && c3[1].native==="phrasal_verb" && c3[1].nativeAsked==="");
    ok("…'collocation' or an unknown word becomes 'none', and Claude's word is kept", c3.length===5 && c3[2].native==="none" && c3[2].nativeAsked==="collocation" && c3[3].native==="none" && c3[3].nativeAsked==="idiom");
    ok("…no answer at all becomes 'none'", c3.length===5 && c3[4].native==="none" && c3[4].nativeAsked==="");
    ok("version 2 cleans the same reply without any native field", c2.length===5 && c2.every(x=>!("native" in x) && !("nativeAsked" in x)) && c2.map(x=>x.label).join()===c3.map(x=>x.label).join());
  });

  ok("no page errors so far: "+errs.join(" | "), errs.length===0);
  await p.close();

  /* ---- part 2: the own-key version ---- */
  const GOOD="sk-or-test-good";
  const reply=content=>({id:"x",choices:[{index:0,message:{role:"assistant",content:content},finish_reason:"stop"}]});
  const seen=[];
  async function fakeAI(route){
    const req=route.request(), cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:cors});
    const body=JSON.parse(req.postData()||"{}"), last=String(((body.messages||[]).slice(-1)[0]||{}).content||"");
    if((req.headers()["authorization"]||"")!=="Bearer "+GOOD) return route.fulfill({status:401,headers:cors,body:"{}"});
    if(last.indexOf(MCSTART)>=0) seen.push(body);
    const out = last.indexOf("Reply with the single word: ok")>=0 ? reply("ok")
      : last.indexOf(MCSTART)>=0 ? reply(JSON.stringify({mistakes:[{original:"the plumber come",fixed:"the plumber came",label:"tense",real:true,zh:"yes",zhWhy:"中文不标时态",why:"Past."}]}))
      : last.indexOf("You are a warm, precise English teacher")>=0 ? reply(JSON.stringify({strengths:["Clear."],corrections:[],modelStory:"A native version.",highlights:[],levelCheck:{sitsAt:"B1",meetsTarget:true,note:"ok",readyFor:null},nextTip:"Next tip."}))
      : reply("{}");
    return route.fulfill({status:200,headers:Object.assign({"Content-Type":"application/json"},cors),body:JSON.stringify(out)});
  }
  const srv=http.createServer((q,s)=>{ s.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}); s.end(fs.readFileSync(path.join(process.cwd(),OWNFILE))); });
  await new Promise(r=>srv.listen(0,"127.0.0.1",r));
  const OURL="http://127.0.0.1:"+srv.address().port+"/", LP="data/users/local/store/";
  const idb=pg=>pg.evaluate(()=>new Promise(r=>{ const q=indexedDB.open("scene-and-say"); q.onsuccess=()=>{ const st=q.result.transaction("docs").objectStore("docs"), out={}; const c=st.openCursor(); c.onsuccess=()=>{ const x=c.result; if(x){ out[x.key]=x.value; x.continue(); } else r(out); }; }; }));

  await section("Own-key version: the check uses your own service and names it", async()=>{
    const ctx=await b.newContext({viewport:{width:1280,height:900}});
    await ctx.route(/^https:\/\/openrouter\.ai\//,fakeAI);
    const q=await ctx.newPage(); q.on('pageerror',e=>errs.push(e.message)); q.setDefaultTimeout(5000);
    await q.goto(OURL); await q.waitForTimeout(500);
    await q.evaluate(key=>{ localStorage.setItem('ss.own.v1',JSON.stringify({service:"openrouter",base:"https://openrouter.ai/api/v1",model:"openai/gpt-5.4-mini",key:key})); },GOOD);
    await q.reload(); await q.waitForTimeout(1200);
    await q.fill('#ownseed','Yesterday the plumber come and fixed the sink.'); await q.click('#btn-own-check'); await q.waitForTimeout(900);
    const get=async()=>{ const all=await idb(q), out=[]; for(const k in all) if(k.startsWith(LP+"history/")) for(const rid in (all[k].records||{})) if(all[k].records[rid]) out.push(all[k].records[rid]); return out; };
    const t=Date.now(); let es=[]; while(Date.now()-t<6000){ es=await get(); if(es.length===1&&es[0].mistakes) break; await q.waitForTimeout(150); }
    const m=es[0]&&es[0].mistakes||{};
    ok("the entry gets its check from your own service", es.length===1 && seen.length===1 && (m.items||[]).length===1 && m.items[0].fixed==="the plumber came" && m.items[0].inText===true);
    ok("…named as your service and model, not a Claude model", m.tier==="own" && m.model==="openrouter · openai/gpt-5.4-mini" && m.asked==="");
    ok("…and never your key", !JSON.stringify(es).includes(GOOD));
    await ctx.close();
  });

  ok("no page errors: "+errs.join(" | "), errs.length===0);
  srv.close();
  await b.close();
})();
