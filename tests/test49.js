// v53 (M7 "Practise your own mistakes", slice A, plan of 3 Nov, Siyy's "Go"): word mistakes into the word bank.
// On Patterns, each mistake shows once, with ×N when you made it again ("the same" = the same old and fixed words,
// word endings ignored) and the last date, the most repeated first. Word choice and collocation mistakes get "Pin this":
// it asks Claude for a word card (the "Add a note" request, with your own fixed sentence), and the card keeps your old
// version. Each line says how many word mistakes are not pinned yet. When a later mistake check finds a pinned mistake
// again, the card says "Made again on …" and the word is due in Spot it at once, its streak starting again.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const APP=process.argv[3]||'../app/scene-and-say.html';
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const weekKey=t=>{ const d=new Date(t); d.setHours(12,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return ymd(d.getTime()); };
const MODEL="claude-sonnet-5-5";
const mcHash=t=>{ let h=5381; t=String(t); for(let i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return t.length+"-"+h.toString(36); };
const words=s=>(String(s).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g)||[]).length;
const IT=(label,original,fixed,extra)=>Object.assign({original,fixed,label,labelAsked:"",real:true,zh:"no",zhWhy:"",why:"Because.",inText:true},extra||{});
/* a story with the current check (items given), or with no check yet (items null) */
const REC=(at,text,items)=>Object.assign({kind:"story",at,doneAt:at,test:false,version:"v52",tier:"default",task:{mode:"story",title:"A scene"},you:text,claude:{}},
  items ? {mistakes:{v:2,at:at+1000,of:mcHash(text.trim()),line:"writing",words:words(text),version:"v52",asked:MODEL,model:MODEL,tier:"default",items}} : {});
const SEED=(byDay,extra)=>{ const db={}, counts={};
  for(const day in byDay){ db[P+"history/"+day]={day,part:1,records:byDay[day]}; const rs=Object.values(byDay[day]), w={writing:0,conversation:0,short:0};
    rs.forEach(r=>{ w.writing+=words(r.you); });
    counts[day]={n:rs.length,t:0,m:rs.filter(r=>r.mistakes).length,u:rs.filter(r=>!r.mistakes).length,w}; }
  db[P+"meta/history"]={counts,copied:{done:true,at:NOW-30*D,n:0}};
  return Object.assign(db,extra||{}); };
const QUIET={}; QUIET[P+"meta/anchors"]={check:{v:2,model:MODEL},picked:NOW-20*D,ids:[{rid:"r-none",day:ymd(DAY(20)),line:"writing"}],base:{"r-none":[]},
  runs:[{at:NOW,week:weekKey(NOW),v:2,asked:MODEL,model:MODEL,kappa:0.9,n:12}]};
const W=(id,term,extra)=>Object.assign({id,createdAt:NOW-10*D,term,kind:"phrase",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:""},extra||{});
const block=(f,a0,b0)=>{ const s=fs.readFileSync(f,'utf8'), a=s.indexOf(a0), b=s.indexOf(b0); return a>=0&&b>a ? s.slice(a,b) : ""; };

/* three checked stories: "discuss about" twice (different endings), two collocations, one article */
const TA="Tomorrow we will discuss about the new plan. I want to make a photo of the board.";
const TB="Yesterday we discussed about the plan with the client. It went well.";
const TC="Finally we have to do a decision about the budget.";
const rA=REC(DAY(6),TA,[IT("word_choice","discuss about","discuss"),IT("collocation","make a photo","take a photo"),IT("articles","the board","a board")]);
const rB=REC(DAY(3),TB,[IT("word_choice","discussed about","discussed")]);
const rC=REC(DAY(1),TC,[IT("collocation","do a decision","make a decision")]);
const byDay=()=>{ const o={}; [["rA",rA],["rB",rB],["rC",rC]].forEach(([k,r])=>{ const d=ymd(r.at); (o[d]=o[d]||{})[k]=JSON.parse(JSON.stringify(r)); }); return o; };

(async()=>{
  /* ---------- part 1: "the same mistake" (no browser) ---------- */
  const section0=(name,fn)=>{ console.log('— '+name+' —'); try{ fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const pat=block(APP,'/* PAT:BEGIN','/* PAT:END */'), mc=block(APP,'/* MC:BEGIN','/* MC:END */');
  const C={}; vm.createContext(C);
  section0("The same mistake: the same words, endings ignored", ()=>{
    ok("the counting is still one block with no database or screen in it", pat.length>0 && !/docRef|document\.|\$\(|localStorage/.test(pat));
    vm.runInContext(mc+pat,C);
    const k=C.patKey;
    ok("-ed and -ing count as the same ("+k("discussed about","discussed")+")", k("discuss about","discuss")===k("discussed about","discussed") && k("discussing about","discussing")===k("discuss about","discuss"));
    ok("plurals and capitals count as the same", k("Clients","customers")===k("client","customer") && k("boxes","box")===k("box","box"));
    ok("-ies and -ied count as the same", k("replies","answer")===k("reply","answer") && k("studied","learned")===k("study","learn"));
    ok("a word that only ends in s keeps it (class, bus, this)", C.patStem("class")==="class" && C.patStem("bus")==="bus" && C.patStem("this")==="this");
    ok("irregular forms don't match (make / made): the plan's own limit", k("make a photo","take a photo")!==k("made a photo","took a photo"));
    ok("another fix is another mistake", k("discuss about","discuss")!==k("discuss about","talk about"));
    const g=C.patGroup([
      {original:"discuss about",fixed:"discuss",at:1,rid:"a"},{original:"make a photo",fixed:"take a photo",at:5,rid:"b"},
      {original:"discussed about",fixed:"discussed",at:3,rid:"c"},{original:"do a decision",fixed:"make a decision",at:9,rid:"d"}]);
    ok("each mistake once, the most repeated first, then the most recent ("+g.map(x=>x.item.original+"×"+x.n).join(", ")+")",
      g.length===3 && g[0].n===2 && g[0].item.original==="discussed about" && g[0].last===3 && g[0].first===1 && g[1].item.original==="do a decision" && g[2].item.original==="make a photo");
    ok("nothing given: an empty list", C.patGroup(null).length===0 && C.patGroup([]).length===0);
  });

  /* ---------- part 2: the page ---------- */
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const p=await b.newPage({viewport:{width:1000,height:1100}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const start=async(db,ls)=>{ const u='file://'+process.cwd()+'/'+MOCKFILE;
    await p.goto('about:blank'); await p.goto(u);
    await p.evaluate(([d,ls])=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d||{})); for(const k in ls||{}) localStorage.setItem(k,ls[k]); },[db||{},ls||{}]);
    await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700); };
  const dbAll=()=>p.evaluate(()=>window.__mockdb());
  const terms=async()=>{ const d=await dbAll(), o={}; for(const k in d) if(k.startsWith(P+"terms/")) o[k.split('/').pop()]=d[k]; return o; };
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const sec=ln=>'#pat-host .patsec[data-line="'+ln+'"]';
  const openPat=async()=>{ await p.click('#nav-patterns'); await until(async()=>(await p.$$('#pat-host .patsec')).length===3); };
  const bar=async(label)=>{ await p.click(sec("writing")+' .pat-bar[data-label="'+label+'"]'); await p.waitForTimeout(200); };
  const row=key=>sec("writing")+' .pat-item[data-key="'+key+'"]';
  const dateOf=t=>p.evaluate(t=>new Date(t).toLocaleDateString(undefined,{day:"numeric",month:"short"}),t);
  const KD="discuss about → discuss", KP="mak a photo → tak a photo", KM="do a decision → mak a decision";
  const dec=W("tDec","make a decision",{situation:"From a project meeting."});

  await section("Patterns: each mistake once, with ×N and Pin this", async()=>{
    const db=SEED(byDay(),Object.assign({},QUIET)); db[P+"terms/tDec"]=dec;
    await start(db); await openPat();
    await bar("word_choice");
    const its=await p.$$eval(sec("writing")+' .pat-items .pat-item',xs=>xs.map(x=>x.textContent));
    ok("word choice: the two 'discuss about' show as one row ("+its.join(" | ")+")", its.length===1);
    ok("…with the newest version, ×2 and the last date", its[0].startsWith("discussed about → discussed") && (await p.textContent(row(KD)+' .pat-n'))==="×2" && (await p.textContent(row(KD)+' .when'))==="last "+(await dateOf(rB.at)));
    ok("…and a Pin this button that says what it does", (await p.textContent(row(KD)+' .pat-pin'))==="Pin this" && (await p.getAttribute(row(KD)+' .pat-pin','aria-label'))==="Pin “discussed” to your word bank");
    await bar("articles");
    ok("a mistake made once has no ×N and no 'last'", !(await p.$(row("th board → a board")+' .pat-n')) && (await p.textContent(row("th board → a board")+' .when'))===(await dateOf(rA.at)));
    ok("grammar mistakes (articles) have no Pin this", !!(await p.$(row("th board → a board"))) && !(await p.$(row("th board → a board")+' .pat-pin')));
    await bar("collocation");
    const co=await p.$$eval(sec("writing")+' .pat-item',xs=>xs.filter(x=>x.querySelector('.pat-pin,.pat-pinned')).map(x=>x.getAttribute('data-key')));
    ok("collocations have Pin this too, the most recent first ("+co.join(" | ")+")", co.join(" | ")===[KD,KM,KP].join(" | "));
    ok("the writing line says how many word mistakes are not pinned yet", /^3 word mistakes not pinned yet\. Open Word choice or Collocation and tap “Pin this”/.test(await p.textContent(sec("writing")+' .pat-unpinned')));
    ok("no such line where there are no word mistakes", !(await p.$(sec("conversation")+' .pat-unpinned')) && !(await p.$(sec("short")+' .pat-unpinned')));
    ok("no mistake check and no other request was sent", (await p.evaluate(()=>(window.__mcCalls||[]).length))===0 && (await p.evaluate(()=>window.__prompts.filter(s=>s.indexOf("file an expression")>=0).length))===0);
  });

  await section("Pin this: a new word card that keeps your old version", async()=>{
    const before=Object.keys(await terms()).length;
    await p.click(row(KD)+' .pat-pin');
    const t=await until(async()=>Object.values(await terms()).find(x=>x.source==="mistake"));
    const asks=await p.evaluate(()=>window.__prompts.filter(s=>s.indexOf("file an expression")>=0));
    ok("one request: the 'Add a note' one, for the fixed words", asks.length===1 && asks[0].includes("EXPRESSION: discussed\n"));
    ok("…with your own sentence, fixed, as the example", asks[0].includes("THEIR EXAMPLE SENTENCE: Yesterday we discussed the plan with the client."));
    ok("…and what you wrote and why", asks[0].includes("they wrote “discussed about”; the fix was “discussed”. Why: Because."));
    ok("a new word is saved", !!t && Object.keys(await terms()).length===before+1);
    const m=(t&&t.mistakes||[])[0]||{};
    ok("it keeps the mistake: old and fixed words, label, practice, line, when pinned", t.mistakes.length===1 && m.original==="discussed about" && m.fixed==="discussed" && m.label==="word_choice" && m.rid==="rB" && m.day===ymd(rB.at) && m.line==="writing" && m.at===rB.at && m.pinnedAt>=NOW);
    ok("its example is your fixed sentence, and its 'situation' says what you wrote", t.example==="Yesterday we discussed the plan with the client." && t.situation==="You wrote “discussed about” instead, in your writing on "+(await dateOf(rB.at))+".");
    ok("the rest comes from the answer, like a note (term, meaning, theme)", t.term==="discussed" && t.meaning==="the meaning in the sentence" && t.theme==="At Work" && t.example2==="Another sentence with the same meaning.");
    await until(async()=>(await p.$(row(KD)+' .pat-pinned')));
    ok("the row now says it's in your word bank", (await p.textContent(row(KD)+' .pat-pinned'))==="In your word bank" && !(await p.$(row(KD)+' .pat-pin')));
    ok("…with a short message", (await p.textContent(row(KD)+' .pat-pinmsg'))==="Pinned under At Work.");
    ok("one fewer not pinned", /^2 word mistakes not pinned yet/.test(await p.textContent(sec("writing")+' .pat-unpinned')));
  });

  await section("Pin this when the same meaning is saved already: no second entry", async()=>{
    const before=Object.keys(await terms()).length;
    await p.click(row(KM)+' .pat-pin');
    await until(async()=>((await terms()).tDec.mistakes||[]).length===1);
    const d=(await terms()).tDec;
    ok("no new word", Object.keys(await terms()).length===before);
    ok("the old version goes onto the saved card", d.mistakes.length===1 && d.mistakes[0].original==="do a decision" && d.mistakes[0].rid==="rC" && d.term==="make a decision" && d.situation==="From a project meeting.");
    await until(async()=>(await p.$(row(KM)+' .pat-pinmsg')));
    ok("the message says where it went", (await p.textContent(row(KM)+' .pat-pinmsg'))==="Already saved as “make a decision”: your old version is now on its card.");
    ok("one left to pin", /^1 word mistake not pinned yet.*practises it like/.test(await p.textContent(sec("writing")+' .pat-unpinned')));
  });

  await section("The word card shows your old version", async()=>{
    await p.click(row(KD)+' .pat-pinned'); await p.waitForTimeout(300);
    ok("'In your word bank' opens the word on the Words page", await p.isVisible('#v-words') && await p.$eval('#wordlist .wordrow[data-id] input[data-term]',()=>true));
    const id=Object.entries(await terms()).find(([k,x])=>x.source==="mistake")[0];   /* a stored word's id is its key */
    const r='#wordlist .wordrow[data-id="'+id+'"]';
    ok("the word is open", (await p.getAttribute(r+' .wordbtn','aria-expanded'))==="true");
    ok("its row says 'from a mistake'", (await p.$$eval(r+' .srctag',xs=>xs.map(x=>x.textContent))).includes("from a mistake"));
    ok("its card says 'Your old version: discussed about (date)'", (await p.textContent(r+' .term-old'))==="Your old version: discussed about ("+(await dateOf(rB.at))+")" && !!(await p.$(r+' .term-old s')));
    ok("no 'Where you met it' line on a card from a mistake", !(await p.$$eval(r+' .term-where',xs=>xs.some(x=>x.textContent.startsWith("Where you met it")))));
    await p.click('#wordlist .wordrow[data-id="tDec"] .wordbtn'); await p.waitForTimeout(200);
    const dr='#wordlist .wordrow[data-id="tDec"]';
    ok("a saved word that got an old version shows it, and keeps its own 'Where you met it'", (await p.textContent(dr+' .term-old')).startsWith("Your old version: do a decision") && (await p.$$eval(dr+' .term-where',xs=>xs.some(x=>x.textContent==="Where you met it: From a project meeting."))));
    ok("…and no 'from a mistake' tag (it wasn't made from one)", !(await p.$$eval(dr+' .srctag',xs=>xs.map(x=>x.textContent))).includes("from a mistake"));
  });

  await section("Made again: the card says so and the word is due at once", async()=>{
    /* "discuss" was pinned two days ago from rB, then spotted with no cue yesterday: resting for days */
    const pinned=W("tDis","discuss",{source:"mistake",situation:"You wrote “discussed about” instead.",
      mistakes:[{original:"discussed about",fixed:"discussed",label:"word_choice",rid:"rB",day:ymd(rB.at),at:rB.at,line:"writing",pinnedAt:NOW-2*D}],
      spot:{last:"nocue",at:NOW-D,history:[{at:NOW-D,stage:"nocue"}]}});
    const rN=REC(NOW-3600000,"Today we are discussing about the budget again.",null);     // after the pin: counts
    const rOld=REC(DAY(4),"Last week we discussed about it already.",null);              // before the pin: doesn't
    const rQ=REC(NOW-7200000,"She discusses about money a lot.",null);                    // marked "not really a mistake": doesn't
    const rB2=Object.assign({},rB); delete rB2.mistakes;                                  // the practice it was pinned from, marked again: doesn't
    const days={}; [["rN",rN],["rOld",rOld],["rQ",rQ],["rB",rB2]].forEach(([k,r])=>{ const d=ymd(r.at); (days[d]=days[d]||{})[k]=r; });
    const db=SEED(days,Object.assign({},QUIET)); db[P+"terms/tDis"]=pinned;
    const pend=[["rN",rN],["rOld",rOld],["rQ",rQ],["rB",rB2]].map(([k,r])=>({rid:k,day:ymd(r.at)}));
    const extra=[IT("word_choice","discussing about","discussing"),IT("word_choice","discussed about","discussed"),IT("word_choice","discusses about","discusses",{real:false})];
    await start(db,{"ss.mcPending":JSON.stringify(pend),"__mcExtra":JSON.stringify(extra)});
    await until(async()=>(await p.evaluate(()=>(window.__mcCalls||[]).length))===4 && (await p.evaluate(()=>localStorage.getItem("ss.mcPending")))===null,8000);
    await p.waitForTimeout(400);
    const t=(await terms()).tDis;
    ok("the four practices were checked", (await p.evaluate(()=>(window.__mcCalls||[]).length))===4);
    ok("made again: only the practice after the pin, with that practice's date ("+JSON.stringify(t.madeAgain)+")", Array.isArray(t.madeAgain) && t.madeAgain.length===1 && t.madeAgain[0].rid==="rN" && t.madeAgain[0].at===rN.at);
    ok("the word is due at once: its schedule is reset, its practice record kept", t.spot.resetAt>=NOW && t.spot.at===NOW-D && t.spot.history.length===1 && t.spot.last==="nocue");
    ok("the Spot it board says one word is due again", !(await p.$eval('#spotdue',x=>x.hidden)) && (await p.textContent('#spotdue')).includes("1 due again"));
    await p.click('#nav-words'); await p.waitForTimeout(200);
    await p.click('#wordlist .wordrow[data-id="tDis"] .wordbtn'); await p.waitForTimeout(200);
    ok("the card says 'Made again on <date>. It's back in Spot it.'", (await p.textContent('#wordlist .wordrow[data-id="tDis"] .term-again'))==="Made again on "+(await dateOf(rN.at))+". It's back in Spot it.");
  });

  await section("A practice marked again never counts twice", async()=>{
    const d=await dbAll();
    let k0=null; for(const k in d) if(k.startsWith(P+"history/") && d[k].records && d[k].records.rN) k0=k;
    await p.evaluate(([k0])=>{ const db=JSON.parse(localStorage.getItem('__mockdb')); delete db[k0].records.rN.mistakes; localStorage.setItem('__mockdb',JSON.stringify(db));
      localStorage.setItem('ss.mcPending',JSON.stringify([{rid:"rN",day:db[k0].day}])); },[k0]);
    await p.reload(); await p.waitForTimeout(700);
    await until(async()=>(await p.evaluate(()=>localStorage.getItem("ss.mcPending")))===null,8000);
    await p.waitForTimeout(400);
    const t=(await terms()).tDis;
    ok("rN was checked again", (await p.evaluate(()=>(window.__mcCalls||[]).length))===1);
    ok("still made again once", t.madeAgain.length===1 && t.madeAgain[0].rid==="rN");
  });

  await section("A word you never practised in Spot it: made again is noted, nothing else changes", async()=>{
    const pinned=W("tDis","discuss",{source:"mistake",mistakes:[{original:"discussed about",fixed:"discussed",label:"word_choice",rid:"rB",day:ymd(rB.at),at:rB.at,line:"writing",pinnedAt:NOW-2*D}]});
    const rN=REC(NOW-3600000,"Today we are discussing about the budget again.",null);
    const days={}; days[ymd(rN.at)]={rN};
    const db=SEED(days,Object.assign({},QUIET)); db[P+"terms/tDis"]=pinned;
    await start(db,{"ss.mcPending":JSON.stringify([{rid:"rN",day:ymd(rN.at)}]),"__mcExtra":JSON.stringify([IT("word_choice","discussing about","discussing")])});
    await until(async()=>(await p.evaluate(()=>localStorage.getItem("ss.mcPending")))===null,8000);
    await p.waitForTimeout(400);
    const t=(await terms()).tDis;
    ok("made again is noted", t.madeAgain && t.madeAgain.length===1);
    ok("no Spot it schedule is made up for it (it's new in Spot it anyway)", !t.spot);
  });

  ok("no page errors ("+errs.join("; ").slice(0,160)+")", errs.length===0);
  await b.close();
})();
