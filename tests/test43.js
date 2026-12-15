// v44 (M9 "Save everything"): every practice goes into the practice history, saved as a card or not.
// history/<day> holds one entry per practice (your words, Claude's full reply, the task, the times, the version,
// the tier); a card keeps its latest 12, a word its latest 10 Spot it results, a set its latest 10 Compare results,
// and older ones move into the history first. Siyy's SS copies the practices from before v44 once (COPY_OLD).
// Part 1 runs the claude.ai stand-in (#db), part 2 the own-key page over http with a fake AI service.
const {chromium}=require(process.env.PW||'playwright');
const http=require('http'), fs=require('fs'), path=require('path'), os=require('os');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html', OWNFILE=process.argv[3]||'preview-own.html';
const URL='file://'+process.cwd()+'/'+MOCKFILE;
/* v45: the version the page under test names itself (check_docs.py keeps it equal to the changelog's last row).
   Before, the checks below named a fixed "v44", so every new version would have failed them. */
const ssv=f=>(fs.readFileSync(f,'utf8').match(/var SS_VERSION="(v\d+)"/)||[])[1]||"";
const P="data/users/u_test/store/", NOW=Date.now(), D=86400000;
const ymd=t=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const TODAY=ymd(NOW);
/* noon on a day some days ago, so a practice never lands on the edge of a day */
const DAY=n=>{ const d=new Date(NOW-n*D); d.setHours(12,0,0,0); return d.getTime(); };
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const short=t=>MON[new Date(t).getMonth()]+" "+new Date(t).getDate();

const W=(term,extra)=>Object.assign({createdAt:NOW-30*D,term,kind:"phrase",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:"",register:{level:"neutral",domain:"everyday"}},extra||{});
const ATT=(n,at,extra)=>Object.assign({n,at,mode:"story",level:"B1",userText:"Practice "+n+" text.",strengths:["s"+n],corrections:[],highlights:[],modelStory:"Model "+n+".",nextTip:"Tip "+n+"."},extra||{});
/* a card with practices on the days given (days ago, oldest first) */
const CARD=(title,days,extra)=>Object.assign({createdAt:DAY(days[0]),updatedAt:DAY(days[days.length-1]),title,theme:"At Work",setting:"A Monday stand-up.",whatsHappening:"The build is late.",
  scene:{youAre:"the planner",partnerRole:"your manager",firstLine:"So, where are we?",visualDetails:[],usefulLanguage:[]},attempts:days.map((d,i)=>ATT(i+1,DAY(d)))},extra||{});
const SPOTH=days=>({last:"nocue",at:DAY(days[days.length-1]),history:days.map((d,i)=>({at:DAY(d),stage:"nocue",reply:"Old reply "+(i+1)+".",feedback:"Old feedback "+(i+1)+".",model:"Old model "+(i+1)+".",sit:"old scene "+(i+1),setting:"a work meeting"}))});
const SET=(words,extra)=>Object.assign({createdAt:NOW-30*D,updatedAt:NOW-30*D,words,kind:"words",topic:"",source:"own",explain:{core:"core difference",uses:[]}},extra||{});
const CMPH=days=>({last:"right",at:DAY(days[days.length-1]),history:days.map((d,i)=>({at:DAY(d),right:true,sit:"old twin scene "+(i+1),setting:"a work meeting",
  items:[{sit:"Old situation A"+(i+1),answer:"park",detail:"d1",reply:"Let's park it.",chosen:"park",ok:true,feedback:"Right.",better:"Let's park it for now."},{sit:"Old situation B"+(i+1),answer:"hold off on something",detail:"d2",reply:"Let's hold off on it.",chosen:"hold off on something",ok:true,feedback:"Right.",better:"We'll hold off."}]}))});
const DONE={}; DONE[P+"meta/history"]={copied:{done:true,at:NOW-30*D,n:0}};   /* the one-time copy already ran: isolates a test from it */
const withDone=o=>Object.assign({},DONE,o);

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
  const dbAll=(pg)=>(pg||p).evaluate(()=>window.__mockdb());
  const histDocs=async(pg)=>{ const d=await dbAll(pg), o={}; for(const k in d) if(k.startsWith(P+"history/")) o[k.slice((P+"history/").length)]=d[k]; return o; };
  /* every entry in every history document (an emptied place, null, is not an entry) */
  const entries=async(pg)=>{ const h=await histDocs(pg), out=[]; for(const id in h) for(const rid in (h[id].records||{})) if(h[id].records[rid]) out.push(Object.assign({rid,doc:id},h[id].records[rid])); return out; };
  const meta=async(pg)=>(await dbAll(pg))[P+"meta/history"];
  const until=async(fn,ms)=>{ const t=Date.now(); for(;;){ const v=await fn().catch(()=>null); if(v||Date.now()-t>(ms||5000)) return v; await p.waitForTimeout(100); } };
  const theme=async(name)=>{ await p.click('#themegrid .theme:has-text("'+name+'")'); await p.waitForTimeout(500); };
  const tell=async(text)=>{ await p.fill('#story-text',text); await p.click('#btn-check'); await p.waitForTimeout(500); };
  const say=async(text)=>{ await p.fill('#chat-text',text); await p.click('#btn-send'); await p.waitForTimeout(400); };
  const spotRound=async()=>{ await p.click('#nav-words'); await p.waitForTimeout(200); await p.click('#spot-open'); await p.click('#spot-n .chip >> text=1'); await p.click('#spot-start'); await p.waitForTimeout(600); };
  const spotAnswer=async(text)=>{ await p.fill('#spot-reply',text); await p.click('#spot-check'); await p.waitForTimeout(500); };
  const cmpRound=async()=>{ await p.click('#nav-compare'); await p.waitForTimeout(200); await p.click('#cmp-round-open'); await p.click('#cr-n .chip >> text=1'); await p.click('#cr-start'); await p.waitForTimeout(600); };
  /* answer every Compare situation right: "case N" means the N-th word of the set is best */
  const cmpAnswer=async()=>{
    const words=await p.$$eval('#cr-item .cr-word',xs=>xs.map(x=>x.textContent));
    const sits=await p.$$eval('#cr-item .cr-sit .spot-sit',xs=>xs.map(x=>x.textContent));
    for(let i=0;i<sits.length;i++){ const k=Number((sits[i].match(/case (\d+)/)||[])[1])-1; await p.fill('#cr-item .cr-sit[data-i="'+i+'"] .cr-reply','I think we should '+words[k]+' this one.'); }
    await p.click('#cr-check'); await p.waitForTimeout(500);
  };

  await section("The stand-in database behaves like the platform's", async()=>{
    await start({});
    const r=await p.evaluate(async()=>{
      const db=await window.claude.use("db"), c=db.doc("data/users/u_test/store").collection("zz"), out={};
      await c.doc("a").set({o:{x:1,y:{p:1,q:2}},arr:[1,2],s:"a"});
      await c.doc("a").update({o:{y:{q:3}},arr:[9]});
      out.merged=(await c.doc("a").get()).data();
      try{ await c.doc("nope").update({a:1}); out.missing="resolved"; }catch(e){ out.missing=e.code; }
      out.l1=await c.doc("a").acquire({holder:"A",ttlMs:5000});
      out.l2=await c.doc("a").acquire({holder:"B",ttlMs:5000});
      out.l3=await c.doc("a").acquire({holder:"A",ttlMs:5000});
      await c.doc("b").set({createdAt:3}); await c.doc("c").set({createdAt:1}); await c.doc("d").set({other:1});
      out.order=(await c.orderBy("createdAt","asc").get()).docs.map(d=>d.id);
      out.byId=(await c.get()).docs.map(d=>d.id);
      out.where=(await c.where("createdAt",">=",2).get()).docs.map(d=>d.id);
      out.lim=(await c.orderBy("createdAt").limit(1).get()).docs.map(d=>d.id);
      try{ await c.limit(0).get(); out.lim0="resolved"; }catch(e){ out.lim0=e.code; }
      return out;
    });
    ok("update merges inner objects and replaces arrays (like the platform)", JSON.stringify(r.merged)===JSON.stringify({o:{x:1,y:{p:1,q:3}},arr:[9],s:"a"}));
    ok("update on a missing document is refused with invalid_argument", r.missing==="invalid_argument");
    ok("acquire: one holder at a time, busy is a normal answer, the holder can renew", r.l1&&r.l1.acquired===true && r.l2.acquired===false && !!r.l2.expiresAt && r.l3.acquired===true);
    ok("orderBy puts documents without the field last; no order means by id", JSON.stringify(r.order)==='["c","b","a","d"]' && JSON.stringify(r.byId)==='["a","b","c","d"]');
    ok("where and limit work, and limit must be 1 to 1000", JSON.stringify(r.where)==='["b"]' && JSON.stringify(r.lim)==='["c"]' && r.lim0==="invalid_argument");
  });

  await section("Tell the story: every check is kept, with everything in it", async()=>{
    await start(DONE);
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Tell the story")'); await p.waitForTimeout(200);
    await tell('It was raining and then the bus was late.');
    let es=await until(async()=>{ const e=await entries(); return e.length===1 && e; });
    const e=es&&es[0]||{};
    ok("one entry, in today's document ("+TODAY+"), under its own id", es && es.length===1 && e.doc===TODAY && /^r-\d{6}-[a-z0-9]{5,}$/.test(e.rid));
    ok("kind 'story', the page's own version ("+ssv(MOCKFILE)+"), the Claude tier, not a test run", /^v\d+$/.test(ssv(MOCKFILE)) && e.kind==="story" && e.version===ssv(MOCKFILE) && e.tier==="default" && e.test===false);
    ok("when it started and when you pressed Check", typeof e.at==="number" && e.at<=e.doneAt && Date.now()-e.at<120000);
    ok("the task and its settings: theme, level, title, setting, what's happening", e.task && e.task.mode==="story" && e.task.theme==="At Work" && e.task.level==="B1" && e.task.title==="The plumber's second visit" && /Saturday/.test(e.task.setting) && /leaking/.test(e.task.whatsHappening));
    ok("your exact words", e.you==="It was raining and then the bus was late.");
    ok("Claude's full reply, every field", e.claude && e.claude.modelStory==="The plumber came round again on Saturday." && e.claude.corrections.length===1 && e.claude.levelCheck.sitsAt==="B1" && !!e.claude.nextTip && e.claude.moves.length===3 && e.claude.highlights.length===1);
    ok("not saved as a card, and still kept", Object.keys(await dbAll()).filter(k=>k.includes('/cards/')).length===0 && (await entries()).length===1);
    await tell('It was raining. The bus was late, so I was late too.');
    es=await until(async()=>{ const e=await entries(); return e.length===2 && e; });
    ok("checking again on the same page is a second entry", !!es);
    await p.click('#story-out .btn:has-text("Save as a card")'); await p.waitForTimeout(600);
    const card=Object.values(await dbAll()).find(x=>x&&x.attempts);
    const second=(es||[]).find(x=>/^It was raining\. The bus/.test(x.you));
    ok("the saved card's practice points to its history entry", !!card && !!second && card.attempts[0].rid===second.rid);
    ok("saving adds no entry", (await entries()).length===2);
    const m=await until(async()=>{ const m=await meta(); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].n===2 && m; });
    ok("meta/history counts today's document: 2 practices, 0 test runs", !!m && m.counts[TODAY].t===0);
    /* v46 (M5): the line also counts the practices that have their mistake check, which runs in the background */
    const line="Practice history: 2 practices since "+short(NOW)+" · 2 checked for mistakes.";
    ok("Your data: '"+line+"'", !!(await until(async()=>(await p.textContent('#hist-line'))===line)));
  });

  await section("Write it (a written task): kind 'task', with the task", async()=>{
    await start(DONE,{"ss.acadField":"PhD in Philosophy"});
    await p.evaluate(()=>{ Math.random=()=>0.6; });
    await theme("Academic & Research");
    await p.click('#scene-body .mode:has-text("Write it")'); await p.waitForTimeout(200);
    await tell('This paper argues that responsibility gaps may be smaller than claimed.');
    const es=await until(async()=>{ const e=await entries(); return e.length===1 && e; });
    const e=es&&es[0]||{};
    ok("kind 'task', the task itself and the academic label", e.kind==="task" && /Write the abstract/.test(e.task.task) && e.task.academic===true);
    ok("…and your piece", e.you==="This paper argues that responsibility gaps may be smaller than claimed.");
  });

  await section("Act it out: one entry per chat, both sides, each line with its time", async()=>{
    await start(DONE);
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Act it out")'); await p.waitForTimeout(200);
    await say('Hi, the sink is leaking again.');
    let es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].lines && e[0].lines.length===3 && e; });
    ok("kept after the first reply, before any review", !!es && es[0].kind==="chat" && es[0].claude===null);
    await say('Could you fix it today?');
    es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].lines.length===5 && e; });
    const L=es?es[0].lines:[];
    ok("still one entry for the whole chat", !!es);
    ok("both sides in order: their first line, you, them, you, them", L.map(l=>l.who).join()==="them,you,them,you,them" && L[0].text==="Morning! So it's leaking again, is it?" && L[1].text==="Hi, the sink is leaking again." && L[2].text==="Sure.");
    ok("every line has its time, in order", L.length===5 && L.every(l=>typeof l.at==="number" && l.at>0) && L.every((l,i)=>i===0||l.at>=L[i-1].at));
    ok("their replies say which Claude tier answered", L[2].tier==="quick" && L[4].tier==="quick" && !L[1].tier);
    ok("'you' is your lines", es && es[0].you==="Hi, the sink is leaking again.\nCould you fix it today?");
    await p.click('#btn-review'); await p.waitForTimeout(600);
    es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].claude && e; });
    ok("the review goes into the same entry, with how far it reached", !!es && !!es[0].claude.convo && !!es[0].claude.levelCheck && es[0].reviewedUpTo===5 && es[0].reviewedAt>=es[0].lines[4].at);
    /* a second review that leaves out a field the first one had: the stored review must be the new one, exactly */
    await p.evaluate(()=>localStorage.setItem('__dropField','levelCheck'));
    await say('Thanks, see you at ten.');
    await p.click('#btn-review'); await p.waitForTimeout(600);
    es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].earlier && e; });
    ok("a second review replaces the first in full (no old field left behind)", !!es && es[0].claude && !('levelCheck' in es[0].claude) && !!es[0].claude.convo && es[0].reviewedUpTo===7);
    ok("…and the first review is kept under 'earlier'", !!es && es[0].earlier.length===1 && !!es[0].earlier[0].reply.levelCheck && es[0].earlier[0].upTo===5);
    await p.evaluate(()=>localStorage.removeItem('__dropField'));
    await p.click('#chat-out >> text=Save as a card'); await p.waitForTimeout(600);
    const ck=Object.keys(await dbAll()).find(k=>k.startsWith(P+"cards/")), card=ck&&(await dbAll())[ck];
    ok("the saved card points to the chat's entry", !!card && !!es && card.attempts[0].rid===es[0].rid);
    /* a chat you leave without a review */
    await p.click('#btn-back-scene2'); await p.waitForTimeout(200);
    await p.click('#scene-body .mode:has-text("Act it out")'); await p.waitForTimeout(200);
    await say('Is it covered by the landlord?');
    await p.click('#nav-words'); await p.waitForTimeout(400);
    es=await until(async()=>{ const e=await entries(); return e.length===2 && e; });
    const left=(es||[]).find(x=>/landlord/.test(x.you));
    ok("a chat you leave without a review is kept too (no review in it)", !!left && left.kind==="chat" && left.claude===null && left.lines.length===3);
    ok("…as practice 2 of the card you saved", !!left && !!ck && left.task.card===ck.split("/").pop() && left.task.practice===2);
  });

  await section("Spot it: every check is kept, the misses too; the miss comment is kept but never shown", async()=>{
    await start(withDone({[P+"terms/tB"]:W("bolt",{meaning:"to add something to an existing system without redesigning it",example:"Existing factories do bolt AI onto old layouts."})}));
    await spotRound();
    await spotAnswer("I think it's fine to add it.");
    await spotAnswer("We could just add AI to it.");
    await spotAnswer("Honestly, they just bolted AI onto the old system.");
    const es=(await until(async()=>{ const e=await entries(); return e.length===3 && e; }))||[];
    es.sort((x,y)=>x.task.try-y.task.try);
    ok("three entries for three checks: no cue, hint, bridge", es.length===3 && es.map(e=>e.task.stage).join()==="nocue,hint,bridge" && es.map(e=>e.task.try).join()==="1,2,3");
    ok("misses count as misses", es.length===3 && es[0].pass===false && es[1].pass===false && es[2].pass===true);
    ok("each has the word, its id, the scene and your words", es.every(e=>e.kind==="spot" && e.task.word==="bolt" && e.task.termId==="tB" && /____|onto|planning/.test(e.task.scene)) && es[0].you==="I think it's fine to add it.");
    ok("the hint as you saw it, word hidden", es.length===3 && /Existing factories do ____ AI onto old layouts/.test(es[1].task.hint) && !/bolt/i.test(es[1].task.hint));
    ok("the bridge", es.length===3 && es[2].task.bridge==="Both situations are about adding something on top instead of rebuilding.");
    ok("Claude's comment on each miss is kept", es.length===3 && /you didn't use bolt/.test(es[0].claude.feedback) && /you didn't use bolt/.test(es[1].claude.feedback));
    ok("…and never shown on the page", !/you didn't use/.test(await p.textContent('#v-spot')));
    ok("each try starts when the one before it ended", es.length===3 && es[1].at>=es[0].doneAt-5 && es[2].at>=es[1].doneAt-5 && es.every(e=>e.at<=e.doneAt));
    const t=(await dbAll())[P+"terms/tB"];
    ok("the word's result points to the last check's entry", t && t.spot.history.length===1 && t.spot.history[0].rid===es[2].rid);
  });

  await section("Spot it: the 'I didn't use it right yet' tick goes into the entry", async()=>{
    await start(withDone({[P+"terms/tF"]:W("fire away")}));
    await spotRound();
    await spotAnswer("Sure, fire away and I'll answer.");
    await p.check('#spot-nw-box'); await p.waitForTimeout(500);
    let es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].needsWork===true && e; });
    ok("ticked: the entry says needsWork", !!es && es[0].pass===true);
    await p.uncheck('#spot-nw-box'); await p.waitForTimeout(500);
    es=await until(async()=>{ const e=await entries(); return e.length===1 && e[0].needsWork===false && e; });
    ok("unticked: needsWork false, still one entry", !!es);
  });

  await section("Compare: one entry per check", async()=>{
    await start(withDone({[P+"sets/s1"]:SET(["park","hold off on something"])}));
    await cmpRound(); await cmpAnswer();
    const es=await until(async()=>{ const e=await entries(); return e.length===1 && e; });
    const e=es&&es[0]||{};
    ok("kind 'compare', the set, its words and the situations", e.kind==="compare" && e.task.setId==="s1" && e.task.words.join()==="park,hold off on something" && e.task.situations.length===2 && e.task.situations.every(x=>x.text&&x.answer&&x.detail));
    ok("your replies and Claude's results; all right", Array.isArray(e.you) && e.you.length===2 && e.claude.results.length===2 && e.pass===true);
    const s=(await dbAll())[P+"sets/s1"];
    ok("the set's result points to its entry", s && !!e.rid && s.compare.history.slice(-1)[0].rid===e.rid);
  });

  await section("A card keeps its latest 12; the 13th practice moves the oldest into the history", async()=>{
    const days=[13,12,11,10,9,8,7,6,5,4,3,2];
    await start(withDone({[P+"cards/c12"]:CARD("Twelve practices",days)}));
    await p.click('#nav-cards'); await p.waitForTimeout(300);
    ok("12 practices: 'Practise again' is there (no limit any more)", await p.isVisible('.saved:has-text("Twelve practices") .again') && (await p.textContent('.saved:has-text("Twelve practices") .saved-head')).includes("12 practices"));
    await p.click('.saved:has-text("Twelve practices") .again'); await p.waitForTimeout(400);
    await tell('This time I said where we are first.');
    ok("the button says 'Save as Practice 13'", (await p.textContent('#story-out .btn:has-text("Save as Practice")'))==="Save as Practice 13");
    await p.click('#story-out .btn:has-text("Save as Practice 13")'); await p.waitForTimeout(800);
    let c=(await dbAll())[P+"cards/c12"];
    ok("the card holds 12: practices 2 to 13", c && c.attempts.length===12 && c.attempts[0].n===2 && c.attempts[11].n===13);
    ok("practice 13 points to its entry", c && /^r-/.test(c.attempts[11].rid));
    const es=await entries(), old=es.find(e=>e.rid==="o-c12-"+DAY(13));
    ok("practice 1 is in the history, in the document of its own day ("+ymd(DAY(13))+")", !!old && old.doc===ymd(DAY(13)));
    ok("…marked as from before Save everything, with where it came from", !!old && old.before===true && old.from.kind==="card" && old.from.id==="c12" && old.from.n===1 && old.kind==="story");
    ok("…with your words, the full feedback and the scene", !!old && old.you==="Practice 1 text." && old.claude.modelStory==="Model 1." && old.claude.nextTip==="Tip 1." && old.task.title==="Twelve practices" && old.task.setting==="A Monday stand-up.");
    ok("2 entries now: the old practice and the new check", es.length===2);
    await p.click('#nav-cards'); await p.waitForTimeout(300);
    ok("the card says '13 practices'", (await p.textContent('.saved:has-text("Twelve practices") .saved-head')).includes("13 practices"));
    ok("no limit message anywhere", !/its limit|already holds/.test(await p.textContent('#v-cards')));
    await p.click('.saved:has-text("Twelve practices") .again'); await p.waitForTimeout(400);
    await tell('And this time I asked a question at the end.');
    await p.click('#story-out .btn:has-text("Save as Practice 14")'); await p.waitForTimeout(800);
    c=(await dbAll())[P+"cards/c12"];
    ok("practice 14: the card holds 3 to 14, and practice 2 moved too", c && c.attempts.length===12 && c.attempts[0].n===3 && c.attempts[11].n===14 && (await entries()).some(e=>e.rid==="o-c12-"+DAY(12) && e.from.n===2));
  });

  await section("A word keeps its latest 10 Spot it results; the 11th moves the oldest", async()=>{
    const days=[11,10,9,8,7,6,5,4,3,2];
    await start(withDone({[P+"terms/tF"]:W("fire away",{spot:SPOTH(days)})}));
    await spotRound(); await spotAnswer("Sure, fire away.");
    const t=await until(async()=>{ const t=(await dbAll())[P+"terms/tF"]; return t && t.spot.history.length===10 && t.spot.history[9].rid && t; });
    ok("the word holds 10, the newest with its entry's id", !!t && t.spot.history[0].at===DAY(10));
    const old=(await entries()).find(e=>e.rid==="o-tF-"+DAY(11));
    ok("the oldest result is in the history, in its own day, with what you wrote", !!old && old.doc===ymd(DAY(11)) && old.before===true && old.from.kind==="word" && old.from.id==="tF" && old.you==="Old reply 1." && old.claude.feedback==="Old feedback 1." && old.task.word==="fire away");
    /* v45 (Siyy, 26 Oct: "Yes, match them"): Spot it numbers its results like a card, by their real practice number */
    ok("each result keeps its practice number: 2 to 11 on the word, 1 in the history", !!t && t.spot.history[0].n===2 && t.spot.history[9].n===11 && !!old && old.from.n===1);
    await p.click('#spot-next'); await p.click('#spot-back'); await p.waitForTimeout(200);
    await p.click('.wordbtn:has-text("fire away")'); await p.waitForTimeout(150);
    const chips=await p.$$eval('.worddetail:visible .spotrec .chip',xs=>xs.map(x=>x.textContent));
    ok("the word's Spot it record shows Practice 2 to Practice 11, like a card ("+chips[0]+" … "+chips[chips.length-1]+")", chips.length===10 && chips[0]==="Practice 2" && chips[9]==="Practice 11");
  });

  await section("A set keeps its latest 10 Compare results; the 11th moves the oldest", async()=>{
    const days=[11,10,9,8,7,6,5,4,3,2];
    await start(withDone({[P+"sets/s1"]:SET(["park","hold off on something"],{compare:CMPH(days)})}));
    await cmpRound(); await cmpAnswer();
    const s=await until(async()=>{ const s=(await dbAll())[P+"sets/s1"]; return s && s.compare.history.length===10 && s.compare.history[9].rid && s; });
    ok("the set holds 10, the newest with its entry's id", !!s && s.compare.history[0].at===DAY(10));
    const old=(await entries()).find(e=>e.rid==="o-s1-"+DAY(11));
    ok("the oldest result is in the history, in its own day, with the situations and your replies", !!old && old.doc===ymd(DAY(11)) && old.before===true && old.from.kind==="set" && old.task.situations[0].text==="Old situation A1" && old.you[0]==="Let's park it." && old.claude.results.length===2 && old.pass===true);
    ok("each result keeps its practice number: 2 to 11 on the set, 1 in the history", !!s && s.compare.history[0].n===2 && s.compare.history[9].n===11 && !!old && old.from.n===1);
    await p.click('#cr-next'); await p.click('#cr-back'); await p.waitForTimeout(200);
    await p.click('.setrow[data-id="s1"] .wordbtn'); await p.waitForTimeout(150);
    const chips=await p.$$eval('.setrow[data-id="s1"] .spotrec .chip',xs=>xs.map(x=>x.textContent));
    ok("the set's Compare record shows Practice 2 to Practice 11, like a card ("+chips[0]+" … "+chips[chips.length-1]+")", chips.length===10 && chips[0]==="Practice 2" && chips[9]==="Practice 11");
  });

  await section("Deleting a card, a word or a set: the history keeps their practices", async()=>{
    await start(withDone({[P+"cards/cD"]:CARD("Card to delete",[5,4]),[P+"terms/tD"]:W("word to delete",{spot:SPOTH([6,3])}),[P+"sets/sD"]:SET(["park","hold off on something"],{compare:CMPH([7,2])})}));
    await p.click('#nav-cards'); await p.waitForTimeout(300);
    await p.click('.saved:has-text("Card to delete") .saved-top .trash'); await p.waitForTimeout(200);
    ok("the confirm says the history keeps them", (await p.textContent('#confirm')).includes("This deletes the card and 2 practices from Cards. Your practice history keeps them."));
    await p.click('#confirm-yes'); await p.waitForTimeout(600);
    let es=await entries();
    ok("the card is gone, and both practices are in the history, each in its own day", !(await dbAll())[P+"cards/cD"] && es.some(e=>e.rid==="o-cD-"+DAY(5)&&e.doc===ymd(DAY(5))) && es.some(e=>e.rid==="o-cD-"+DAY(4)&&e.doc===ymd(DAY(4))));
    await p.click('#nav-words'); await p.waitForTimeout(300);
    await p.click('.wordrow:has-text("word to delete") .trash'); await p.click('#confirm-yes'); await p.waitForTimeout(600);
    es=await entries();
    ok("the word is gone, and its Spot it results are in the history", !(await dbAll())[P+"terms/tD"] && es.filter(e=>e.from&&e.from.id==="tD").length===2);
    await p.click('#nav-compare'); await p.waitForTimeout(300);
    await p.click('.setrow[data-id="sD"] .trash'); await p.waitForTimeout(200);
    ok("the set's confirm says the history keeps its record", (await p.textContent('#confirm')).includes("Your practice history keeps its practice record."));
    await p.click('#confirm-yes'); await p.waitForTimeout(600);
    es=await entries();
    ok("the set is gone, and its Compare results are in the history", !(await dbAll())[P+"sets/sD"] && es.filter(e=>e.from&&e.from.id==="sD").length===2);
    ok("6 entries in all, nothing doubled", es.length===6 && new Set(es.map(e=>e.rid)).size===6);
    await p.click('#undo-btn').catch(()=>{}); await p.waitForTimeout(500);
    await p.click('#nav-compare'); await p.waitForTimeout(200);
    await p.click('.setrow[data-id="sD"] .trash'); await p.click('#confirm-yes'); await p.waitForTimeout(600);
    ok("undo, then delete again: still nothing doubled", (await entries()).length===6);
  });

  const SEEDOLD={};
  SEEDOLD[P+"cards/cA"]=CARD("Old card",[9,6,3]);
  SEEDOLD[P+"terms/tA"]=W("old word",{spot:SPOTH([8,3])});
  SEEDOLD[P+"sets/sA"]=SET(["park","hold off on something"],{compare:CMPH([7,1])});
  await section("The one-time copy: every practice from before v44 goes into its own day, once", async()=>{
    await start(SEEDOLD);
    const m=await until(async()=>{ const m=await meta(); return m && m.copied && m.copied.done && m; },8000);
    ok("it runs once at the start and says it's done, with how many", !!m && m.copied.n===7);
    const es=await entries();
    const want=[["o-cA-"+DAY(9),9],["o-cA-"+DAY(6),6],["o-cA-"+DAY(3),3],["o-tA-"+DAY(8),8],["o-tA-"+DAY(3),3],["o-sA-"+DAY(7),7],["o-sA-"+DAY(1),1]];
    ok("all 7 practices, each in the document of its own day", es.length===7 && want.every(([id,d])=>es.some(e=>e.rid===id && e.doc===ymd(DAY(d)) && e.before===true)));
    const after=await dbAll();
    ok("the cards, words and sets are unchanged", ["cards/cA","terms/tA","sets/sA"].every(k=>JSON.stringify(after[P+k])===JSON.stringify(SEEDOLD[P+k])));
    ok("Your data: '7 practices since "+short(DAY(9))+"'", (await p.textContent('#hist-line'))==="Practice history: 7 practices since "+short(DAY(9))+".");
    ok("…and one quiet note today", (await p.textContent('#hist-note'))==="7 older practices were copied into it today, each into the day it happened. Your cards, words and sets haven't changed.");
    const before=JSON.stringify(await histDocs()), at=m&&m.copied.at;
    await p.reload(); await p.waitForTimeout(1200);
    ok("a second visit adds nothing and doesn't run it again", JSON.stringify(await histDocs())===before && (await meta()).copied.at===at);
  });

  await section("The one-time copy reads every word, also past the 1,000 a read returns", async()=>{
    const big={};
    for(let i=0;i<1050;i++){ const d=i<900?2:4; big[P+"terms/w"+String(i).padStart(4,"0")]={createdAt:NOW-(i+1)*60000,term:"w"+i,kind:"word",meaning:"m",usage:"",example:"",theme:"At Work",level:"B2",fromScene:"",register:{level:"neutral",domain:"everyday"},
      spot:{last:"nocue",at:DAY(d)+i,history:[{at:DAY(d)+i,stage:"nocue",reply:"r"+i,feedback:"f",model:"m",sit:"s"}]}}; }
    await start(big);
    const m=await until(async()=>{ const m=await meta(); return m && m.copied && m.copied.done && m; },30000);
    const h=await histDocs(), es=await entries();
    ok("all 1,050 results are copied (the page itself loads only the newest 500)", !!m && m.copied.n===1050 && es.length===1050 && new Set(es.map(e=>e.rid)).size===1050);
    ok("a day past about 240 KB goes on in a second document ("+ymd(DAY(2))+"-2)", !!h[ymd(DAY(2))+"-2"] && h[ymd(DAY(2))].part===1 && h[ymd(DAY(2))+"-2"].part===2);
    ok("every document stays under 256 KiB", Object.keys(h).length>=3 && Object.values(h).every(x=>Buffer.byteLength(JSON.stringify(x))<=262144));
    const c=(await meta()).counts||{};
    ok("the counts add up across the documents", Object.values(c).reduce((a,x)=>a+x.n,0)===1050);
  });

  await section("With the one-time copy off (the public version): nothing is copied until a practice leaves", async()=>{
    const off=path.join(path.dirname(path.resolve(MOCKFILE)),'preview-mock.copyoff.html');
    const html=fs.readFileSync(MOCKFILE,'utf8');
    ok("the app has the switch, set to on here", html.includes("var COPY_OLD=true;"));
    fs.writeFileSync(off,html.replace("var COPY_OLD=true;","var COPY_OLD=false;"));
    await start(SEEDOLD,null,path.basename(off));
    await p.waitForTimeout(1200);
    ok("no history documents, and the copy didn't run", Object.keys(await histDocs()).length===0 && !((await meta())||{}).copied);
    ok("Your data: 'no practices yet'", (await p.textContent('#hist-line'))==="Practice history: no practices yet.");
    await p.click('#nav-cards'); await p.waitForTimeout(300);
    await p.click('.saved:has-text("Old card") .saved-top .trash'); await p.click('#confirm-yes'); await p.waitForTimeout(700);
    const es=await entries();
    ok("deleting the card moves its 3 practices in, each into its own day", es.length===3 && es.every(e=>e.from.id==="cA" && e.doc===ymd(e.at)));
    fs.unlinkSync(off);
  });

  await section("Two devices at the same time: both practices are kept, in one document", async()=>{
    /* two pages in one browser share the stand-in database, like two devices on one account; every read and write waits 150 ms */
    const ctx=await b.newContext({viewport:{width:1000,height:1100}});
    const p1=await ctx.newPage(), p2=await ctx.newPage(); [p1,p2].forEach(x=>{ x.on('pageerror',e=>errs.push(e.message)); x.setDefaultTimeout(8000); });
    await p1.goto(URL); await p1.evaluate(d=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb',JSON.stringify(d)); localStorage.setItem('__mockDelay','150'); },DONE);
    await p1.goto(URL+'#db'); await p1.reload(); await p2.goto(URL+'#db'); await p1.waitForTimeout(2000);
    for(const pg of [p1,p2]){ await pg.click('#themegrid .theme:has-text("At Work")'); await pg.waitForTimeout(900); await pg.click('#scene-body .mode:has-text("Tell the story")'); await pg.waitForTimeout(200); }
    await p1.fill('#story-text','First device story.'); await p2.fill('#story-text','Second device story.');
    await Promise.all([p1.click('#btn-check'),p2.click('#btn-check')]);
    const es=await until(async()=>{ const e=await entries(p1); return e.length===2 && e; },15000);
    ok("both entries are kept, none overwritten", !!es && es.some(e=>e.you==="First device story.") && es.some(e=>e.you==="Second device story."));
    ok("…in today's one document", !!es && es.every(e=>e.doc===TODAY) && Object.keys(await histDocs(p1)).length===1);
    const m=await until(async()=>{ const m=await meta(p1); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].n===2 && m; },8000);
    ok("the day's count is what is really there: 2", !!m);
    await ctx.close();
  });

  await section("A full day goes on in a second document; a chat that outgrows its place moves, never doubled", async()=>{
    const full={};
    full[P+"history/"+TODAY]={day:TODAY,part:1,records:{"r-090000-full1":{kind:"story",at:NOW-3600000,doneAt:NOW-3600000,test:false,version:"v44",tier:"default",task:{mode:"story"},you:"x".repeat(239000),claude:null}}};
    await start(withDone(full));
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Act it out")'); await p.waitForTimeout(200);
    await say('Hi.');
    let h=await until(async()=>{ const h=await histDocs(); return Object.values(h[TODAY].records).length===2 && h; });
    const rid=h && Object.keys(h[TODAY].records).find(k=>k!=="r-090000-full1");
    ok("the chat starts in today's document, where there is still room", !!rid && !h[TODAY+"-2"]);
    for(let i=0;i<4;i++) await say('A long line to fill the day. '+"word ".repeat(300));
    h=await until(async()=>{ const h=await histDocs(); return h[TODAY+"-2"] && h[TODAY+"-2"].records[rid] && h[TODAY+"-2"].records[rid].lines.length===11 && h; },8000);
    ok("when it outgrows the room left, it moves to "+TODAY+"-2, with all its lines", !!h);
    ok("…and its old place is emptied (null), so it is never there twice", !!h && h[TODAY].records[rid]===null && (await entries()).filter(e=>e.rid===rid).length===1);
    ok("both documents stay under 256 KiB", !!h && Object.values(h).every(x=>Buffer.byteLength(JSON.stringify(x))<=262144));
    const m=await until(async()=>{ const m=await meta(); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].n===1 && m.counts[TODAY+"-2"] && m.counts[TODAY+"-2"].n===1 && m; });
    ok("the counts follow it: 1 in each document", !!m);
  });

  await section("Test mode: marked as test runs, a banner on every page, off after a reload", async()=>{
    await start(DONE);
    ok("off at the start: the box is unticked, no banner", !(await p.isChecked('#test-mode')) && await p.isHidden('#testbanner'));
    ok("the box says what it does", /Test mode: while you try things out, practices are still kept, marked as test runs\. It turns off when you close the page\./.test(await p.textContent('#data-hist')));
    await p.check('#test-mode'); await p.waitForTimeout(200);
    const vis=[];
    for(const nav of ['#nav-practice','#nav-words','#nav-cards','#nav-compare']){ await p.click(nav); await p.waitForTimeout(150); vis.push(await p.isVisible('#testbanner')); }
    ok("the banner shows on Practice, Words, Cards and Compare", vis.every(Boolean));
    ok("…and says so", (await p.textContent('#testbanner')).includes("Test mode is on: practices are kept as test runs."));
    await p.click('#nav-practice'); await p.waitForTimeout(150);
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Tell the story")'); await p.waitForTimeout(200);
    ok("…and on the writing page", await p.isVisible('#testbanner'));
    await tell('Just trying it out.');
    const es=await until(async()=>{ const e=await entries(); return e.length===1 && e; });
    ok("the practice is kept, marked as a test run", !!es && es[0].test===true);
    const m=await until(async()=>{ const m=await meta(); return m && m.counts && m.counts[TODAY] && m.counts[TODAY].t===1 && m; });
    ok("counted as a test run, not a practice", !!m && m.counts[TODAY].n===0);
    ok("Your data: '1 test run'", /Practice history: 1 test run\./.test(await p.textContent('#hist-line')));
    await p.click('#testbanner-off'); await p.waitForTimeout(200);
    ok("'Turn off' in the banner turns it off", await p.isHidden('#testbanner') && !(await p.isChecked('#test-mode')));
    await p.click('#nav-practice'); await p.waitForTimeout(200);
    await p.check('#test-mode'); await p.waitForTimeout(100);
    ok("on again from the box", await p.isVisible('#testbanner'));
    await p.reload(); await p.waitForTimeout(700);
    ok("after a reload it is off again", await p.isHidden('#testbanner') && !(await p.isChecked('#test-mode')));
  });

  await section("Back up and Restore carry the history, and Restore never doubles an entry", async()=>{
    await start(DONE);
    await theme("At Work");
    await p.click('#scene-body .mode:has-text("Tell the story")'); await p.waitForTimeout(200);
    await tell('One story for the backup.'); await tell('Two stories for the backup.');
    await until(async()=>(await entries()).length===2);
    await p.click('#nav-practice'); await p.waitForTimeout(200);
    await p.click('#btn-backup'); await p.waitForTimeout(800);
    const dl=await p.evaluate(()=>(window.__downloads||[]).slice(-1)[0]);
    const bk=dl?JSON.parse(dl.data):{data:{}};
    const recs=Object.values(bk.data.history||{}).reduce((a,d)=>a.concat(Object.values(d.records||{})),[]);
    ok("the backup holds the history, entry by entry", recs.length===2 && recs.some(e=>e.you==="One story for the backup."));
    ok("…and says so: '2 practices in your practice history'", /Saved scene-and-say-backup-.*, 2 practices in your practice history\. Keep it somewhere safe/.test(await p.textContent('#data-msg')));
    const file={name:"scene-and-say-backup.json",mimeType:"application/json",buffer:Buffer.from(dl?dl.data:"{}")};
    await p.setInputFiles('#data-file',file); await p.waitForTimeout(900);
    ok("restoring it here: 'Everything in this file is already here.'", (await p.textContent('#data-msg'))==="Everything in this file is already here." && (await entries()).length===2);
    await start(DONE);
    await p.setInputFiles('#data-file',file); await p.waitForTimeout(1200);
    ok("into an empty account: 'Practice history: 2 practices added.'", /Practice history: 2 practices added\./.test(await p.textContent('#data-msg')));
    const es=await entries();
    ok("…the entries come back exactly as they were", es.length===2 && es.every(e=>recs.some(r=>JSON.stringify(r)===JSON.stringify((({rid,doc,...x})=>x)(e)))));
    await p.setInputFiles('#data-file',file); await p.waitForTimeout(900);
    ok("restoring it again doubles nothing", (await p.textContent('#data-msg'))==="Everything in this file is already here." && (await entries()).length===2);
    /* a backup from before v44: cards with old practices, no history */
    const v43={app:"Scene & Say",kind:"backup",version:1,createdAt:NOW-D,data:{cards:{cOld:CARD("From an old backup",[20,10])},terms:{},sets:{},pics:{},meta:{}}};
    await start(DONE);
    await p.setInputFiles('#data-file',{name:"old.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(v43))}); await p.waitForTimeout(1200);
    ok("an old backup: its card comes back, and its 2 practices go into the history", /added 1, updated 0.*Practice history: 2 practices added\./.test(await p.textContent('#data-msg')) && (await entries()).filter(e=>e.from&&e.from.id==="cOld").length===2);
  });

  await section("Your data, while the page is still opening, and without account storage", async()=>{
    await p.goto('about:blank'); await p.goto(URL); await p.waitForTimeout(500);
    ok("no account storage in this view: it says so", (await p.textContent('#hist-line'))==="Practice history: needs your account storage, which this view doesn't have.");
    ok("no page errors so far: "+errs.join(" | "), errs.length===0);
  });
  await p.close();

  /* ---- part 2: the own-key version (browser database, the learner's own AI service) ---- */
  const GOOD="sk-or-test-good";
  function reply(content){ return {id:"x",choices:[{index:0,message:{role:"assistant",content:content},finish_reason:"stop"}]}; }
  async function fakeAI(route){
    const req=route.request(), cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:cors});
    const body=JSON.parse(req.postData()||"{}"), last=String(((body.messages||[]).slice(-1)[0]||{}).content||"");
    if((req.headers()["authorization"]||"")!=="Bearer "+GOOD) return route.fulfill({status:401,headers:cors,body:"{}"});
    const out = last.indexOf("Reply with the single word: ok")>=0 ? reply("ok")
      : last.indexOf("You are a warm, precise English teacher")>=0 ? reply(JSON.stringify({strengths:["Clear."],corrections:[],modelStory:"A native version.",highlights:[],levelCheck:{sitsAt:"B1",meetsTarget:true,note:"ok",readyFor:null},nextTip:"Next tip."}))
      : reply("{}");
    return route.fulfill({status:200,headers:Object.assign({"Content-Type":"application/json"},cors),body:JSON.stringify(out)});
  }
  const srv=http.createServer((q,s)=>{ s.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}); s.end(fs.readFileSync(path.join(process.cwd(),OWNFILE))); });
  await new Promise(r=>srv.listen(0,"127.0.0.1",r));
  const OURL="http://127.0.0.1:"+srv.address().port+"/";
  const LP="data/users/local/store/";
  const idb=pg=>pg.evaluate(()=>new Promise(r=>{ const q=indexedDB.open("scene-and-say"); q.onsuccess=()=>{ const st=q.result.transaction("docs").objectStore("docs"), out={}; const c=st.openCursor(); c.onsuccess=()=>{ const x=c.result; if(x){ out[x.key]=x.value; x.continue(); } else r(out); }; }; }));
  const ownEntries=async pg=>{ const all=await idb(pg), out=[]; for(const k in all) if(k.startsWith(LP+"history/")) for(const rid in (all[k].records||{})) if(all[k].records[rid]) out.push(Object.assign({rid,doc:k.slice((LP+"history/").length)},all[k].records[rid])); return out; };

  await section("Own-key version: the one-time copy and every check go into the browser database", async()=>{
    const ctx=await b.newContext({viewport:{width:1280,height:900}});
    await ctx.route(/^https:\/\/openrouter\.ai\//,fakeAI);
    const q=await ctx.newPage(); q.on('pageerror',e=>errs.push(e.message)); q.setDefaultTimeout(5000);
    await q.goto(OURL); await q.waitForTimeout(500);
    const seed={}; seed[LP+"cards/c1"]=CARD("An own-key card",[5,2]);
    await q.evaluate(([docs,key])=>new Promise(r=>{
      localStorage.setItem('ss.own.v1',JSON.stringify({service:"openrouter",base:"https://openrouter.ai/api/v1",model:"openai/gpt-5.4-mini",key:key}));
      localStorage.removeItem('ss.own.leases');
      const o=indexedDB.open("scene-and-say",1); o.onupgradeneeded=()=>o.result.createObjectStore("docs");
      /* the first visit (before this seed) already ran the copy on an empty database, so forget that, like a fresh start */
      o.onsuccess=()=>{ const tx=o.result.transaction("docs","readwrite"); for(const k in docs) tx.objectStore("docs").put(docs[k],k); tx.objectStore("docs").delete("data/users/local/store/meta/history"); tx.oncomplete=()=>{ o.result.close(); r(); }; };
    }),[seed,GOOD]);
    await q.reload(); await q.waitForTimeout(1500);
    let es=await ownEntries(q);
    ok("the card's 2 old practices are copied into this browser's history, each in its own day", es.length===2 && es.every(e=>e.before===true && e.from.id==="c1" && e.doc===ymd(e.at)));
    const all=await idb(q);
    ok("…and the copy is marked done", !!all[LP+"meta/history"] && all[LP+"meta/history"].copied.done===true && all[LP+"meta/history"].copied.n===2);
    await q.fill('#ownseed','Yesterday the plumber came and fixed the sink.'); await q.click('#btn-own-check'); await q.waitForTimeout(900);
    await q.fill('#story-text','Yesterday the plumber came and he fixed the sink in ten minutes.'); await q.click('#btn-check'); await q.waitForTimeout(900);
    es=await ownEntries(q);
    const mine=es.filter(e=>!e.before);
    ok("two checks, two entries, both kept in the browser database", mine.length===2 && mine.every(e=>e.kind==="story" && /^v\d+$/.test(ssv(OWNFILE)) && e.version===ssv(OWNFILE)));
    ok("'Check my story' is marked as it is (no scene)", mine.some(e=>e.task.asIs===true && e.you==="Yesterday the plumber came and fixed the sink."));
    ok("each entry names your own service and model", mine.length===2 && mine.every(e=>e.tier==="own" && e.model==="openrouter · openai/gpt-5.4-mini"));
    ok("…and never your key", !JSON.stringify(await idb(q)).replace(/"ss\.own[^}]*}/g,"").includes(GOOD) && !JSON.stringify(es).includes(GOOD));
    ok("Your data counts all four", /Practice history: 4 practices since /.test(await q.textContent('#hist-line')));
    await ctx.close();
  });

  ok("no page errors: "+errs.join(" | "), errs.length===0);
  srv.close();
  await b.close();
})();
