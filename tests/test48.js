/* v52: "Missed most" — the words you missed in Spot it 2+ times come first in the word bank (Siyy, 3 Nov).
   A miss = a Spot it practice that needed the hint or the bridge, or that you marked "not right yet". */
const {chromium}=require(process.env.PW||'playwright');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const URL='file://'+process.cwd()+'/preview-mock.html';
const P="data/users/u_test/store/terms/", NOW=Date.now(), D=86400000;
const W=(term,extra)=>Object.assign({createdAt:NOW-3600000,term,kind:"phrase",meaning:"meaning of "+term,usage:"u",example:"An example with "+term+".",theme:"At Work",level:"B2",fromScene:""},extra||{});
/* history entries, oldest first; at = days ago */
const H=(...es)=>{ const hist=es.map(([stage,ago,right])=>Object.assign({at:NOW-ago*D,stage},right===false?{right:false}:{})); const l=hist[hist.length-1]; return {spot:{last:l.stage,at:l.at,history:hist}}; };
(async()=>{
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const p=await b.newPage({viewport:{width:900,height:1000}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(4000);
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,80)+')', false); } };
  const db=async()=>Object.fromEntries(Object.entries(await p.evaluate(()=>window.__mockdb())).filter(([k])=>k.includes('/terms/')).map(([k,v])=>[k.split('/').pop(),v]));
  const start=async(docs)=>{ await p.goto('about:blank'); await p.goto(URL); await p.evaluate(([d,P])=>{ localStorage.clear(); const o={}; for(const k in d) o[P+k]=d[k]; localStorage.setItem('__mockdb',JSON.stringify(o)); },[docs,P]); await p.goto(URL+'#db'); await p.reload(); await p.waitForTimeout(700); await p.click('#nav-words'); await p.waitForTimeout(150); };
  /* the words in the box, in order, with their counts */
  const box=()=>p.$$eval('#word-missed button',bs=>bs.map(b=>b.querySelector('b').textContent+" "+b.textContent.replace(b.querySelector('b').textContent,"").trim()));
  const tagOf=term=>p.$$eval('#wordlist .wordbtn',(bs,term)=>{ const b=bs.find(x=>x.querySelector('b')&&x.querySelector('b').textContent===term); if(!b) return null; const t=[...b.querySelectorAll('.srctag')].find(s=>/missed/.test(s.textContent)); return t?t.textContent:""; },term);

  const words={
    mC:W("cherry",H(["bridge",20],["hint",15],["hint",9],["nocue",4,false])),          // 4 misses
    mA:W("apple",H(["bridge",30],["hint",25],["nocue",20,false])),                     // 3 misses, last miss 20 days ago
    mB:W("banana",H(["hint",12],["bridge",8],["hint",3])),                              // 3 misses, last miss 3 days ago
    mF:W("fig",H(["hint",10],["bridge",4],["nocue",2])),                                // 2 misses (last 4 days ago), then 1 clean spot: still in
    mG:W("grape",Object.assign(H(["bridge",9],["hint",5]),{theme:"Food & Eating Out"})), // 2 misses (last 5 days ago), another theme
    mE:W("elder",H(["hint",30],["bridge",25],["hint",20],["nocue",12],["nocue",5])),   // 3 misses, then 2 clean spots in a row: out
    mD:W("date",H(["hint",8],["nocue",3])),                                             // 1 miss: out
    mK:W("kiwi",H(["nocue",9],["nocue",2])),                                            // never missed
    mN:W("nectarine")                                                                   // never practised
  };

  await section("The box: who is in it, in which order", async()=>{
    await start(words);
    ok("a 'Missed most' box is on the word bank", !!(await p.$('#wordlist #word-missed')) && (await p.textContent('#word-missed')).includes("Missed most"));
    const got=await box();
    ok("order: most misses first, a tie goes to the most recent miss ("+got.join(" | ")+")", got.join(" | ")==="cherry ×4 | banana ×3 | apple ×3 | fig ×2 | grape ×2");
    ok("one miss is not enough (date is not in the box)", !got.some(x=>x.startsWith("date")));
    ok("two no-cue spots in a row take a word out (elder)", !got.some(x=>x.startsWith("elder")));
    ok("words never missed or never practised are not in it", !got.some(x=>/^(kiwi|nectarine)/.test(x)));
    ok("the box comes before the first theme", await p.evaluate(()=>{ const m=document.getElementById('word-missed'), g=document.querySelector('#wordlist .groupname'); return !!m && !!g && !!(m.compareDocumentPosition(g)&Node.DOCUMENT_POSITION_FOLLOWING); }));
    ok("it says what counts as a miss and how a word leaves", /hint or the bridge/.test(await p.textContent('#word-missed')) && /no cue twice in a row/.test(await p.textContent('#word-missed')));
    ok("each word is a button that says what it does", (await p.getAttribute('#word-missed button[data-id="mC"]','aria-label')||"").includes("missed 4 times"));
  });

  await section("The tag on each word row", async()=>{
    await p.click('#wordlist .chip >> text=At Work'); await p.waitForTimeout(150);
    ok("cherry's row says 'missed ×4'", (await tagOf("cherry"))==="missed ×4");
    ok("elder keeps its count on the row ('missed ×3') after leaving the box", (await tagOf("elder"))==="missed ×3");
    ok("date (1 miss) and kiwi (none) have no tag", (await tagOf("date"))==="" && (await tagOf("kiwi"))==="");
    await p.click('#wordlist .chip >> text=All'); await p.waitForTimeout(150);
  });

  await section("A theme filter and the search", async()=>{
    await p.click('#wordlist .chip >> text=Food & Eating Out'); await p.waitForTimeout(150);
    ok("with a theme chosen, only that theme's missed words show (grape)", (await box()).join("|")==="grape ×2");
    await p.click('#wordlist .chip >> text=All'); await p.waitForTimeout(150);
    ok("back to All: all five again", (await box()).length===5);
    await p.fill('#word-q','ban'); await p.waitForTimeout(250);
    ok("no box while searching", !(await p.$('#word-missed')));
    await p.fill('#word-q',''); await p.waitForTimeout(250);
    ok("the box is back when the search is cleared", !!(await p.$('#word-missed')));
    /* (the register label "reg" is added on the Words page by v33; it is not part of this change) */
    const d=await db(), noReg=o=>{ const c=Object.assign({},o); delete c.reg; return JSON.stringify(c); };
    const same=Object.keys(words).every(k=>d[k] && noReg(d[k])===noReg(words[k]));
    ok("nothing new is saved: the counts come from the practice record", same && Object.keys(d).length===Object.keys(words).length);
  });

  await section("A tap opens the word, even when its theme is folded", async()=>{
    /* four newer At Work words (different first words, so they don't group), so apple (older) is folded away under "Show all" */
    const many=Object.assign({},words);
    ["quorum","ledger","pivot","bandwidth"].forEach((w,i)=>{ many["n"+i]=W(w,{createdAt:NOW-i*60000}); });
    await start(many);
    ok("apple starts folded away (not in the list)", !(await p.$('#wordlist input[data-term="mA"]')));
    await p.click('#word-missed button[data-id="mA"]'); await p.waitForTimeout(300);
    ok("after the tap, apple's row is there and open", await p.$eval('#wordlist input[data-term="mA"]',i=>{ const b=i.closest('.wordrow').querySelector('.wordbtn'); return b.getAttribute('aria-expanded')==="true"; }));
    ok("the box stays at the top", !!(await p.$('#word-missed')));
  });

  await section("No box when nothing was missed twice", async()=>{
    await start({mD:words.mD, mK:words.mK, mN:words.mN});
    ok("no 'Missed most' box", !(await p.$('#word-missed')));
  });

  ok("no page errors ("+errs.join("; ").slice(0,120)+")", errs.length===0);
  await b.close();
})();
