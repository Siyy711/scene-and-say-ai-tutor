// v56 (checker trial, plan of 3 Nov, Siyy's "go"): the two "Your pattern" requests move into one shared block
// (PATASK:BEGIN … PATASK:END) with no database or screen in it, and their text stays exactly v55's. The checker trial
// page (tools/check-trial.html) carries the same block: for each rule of the ticked patterns it asks SS's situation
// request twice (the second scene avoids the first), asks a stronger model for three answers whose right mark is known
// (right, the same mistake, wrote around it; the second scene's "right" answer uses a form that looks like nothing),
// then marks every answer twice with SS's own check. It shows the score and the misses, saves a results file, and
// never opens the SS database.
// Public copy: the trial page is a research tool kept in the private repo, so its two sections are left out here.
// The app's own checks (the shared block and its exact request text) are the same as in the private repo.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), path=require('path'), vm=require('vm');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const APP='../app/scene-and-say.html', T='../tools/check-trial.html';
const block=(f,a0,b0)=>{ if(!fs.existsSync(f)) return ""; const s=fs.readFileSync(f,'utf8'), a=s.indexOf(a0), b=s.indexOf(b0,a); return a>=0&&b>a ? s.slice(a,b+b0.length) : ""; };
const NOW=Date.now(), D=86400000;

(async()=>{
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const app=fs.readFileSync(APP,'utf8');
  const mc=block(APP,'/* MC:BEGIN','/* MC:END */'), rule=block(APP,'/* RULE:BEGIN','/* RULE:END */'), pat=block(APP,'/* PATASK:BEGIN','/* PATASK:END */');

  await section("The two requests are one shared block, and their text is v55's", async()=>{
    ok("the requests are one block (PATASK:BEGIN … PATASK:END) with no database or screen in it",
      pat.length>3000 && /function patSituationPrompt\(it,who\)/.test(pat) && /function patCheckPrompt\(it,reply\)/.test(pat) && /function patSitClean\(g\)/.test(pat) && /function patResult\(res\)/.test(pat) &&
      !/docRef|document\.|\$\(|localStorage|SAMPLE|\bS\.|level\(\)|drillOf|\bstr\(/.test(pat));
    ok("SS asks through the block: the situation with patWho, cleaned by patSitClean; the check with patCheckPrompt",
      /SAMPLE\.json\(patSituationPrompt\(it,patWho\(it\)\),\{modelTier:"default",cache:false\}\)/.test(app) && /var c=patSitClean\(g\); if\(!c\) throw \{code:"invalid_json"\};/.test(app) &&
      /SAMPLE\.json\(patCheckPrompt\(it,reply\),\{modelTier:"default",cache:false\}\)/.test(app) && (app.match(/function patSituationPrompt\(/g)||[]).length===1 && (app.match(/function pinSentence\(/g)||[]).length===1);
    const fx=JSON.parse(fs.readFileSync('fixture-v55-pattern-prompts.json','utf8')).cases, ctx={}; vm.createContext(ctx);
    vm.runInContext(mc+rule+pat+'\nthis.run=function(it,who,reply){ return [patSituationPrompt(it,who), patCheckPrompt(it,reply)]; };'+
      '\nthis.clean=patSitClean; this.res=patResult;',ctx);
    fx.forEach((c,i)=>{ const g=ctx.run(c.it,c.who,c.reply);
      ok("case "+(i+1)+" ("+c.it.pat.label+"/"+(c.it.pat.rule||"no rule")+"): the situation request is exactly v55's", g[0]===c.situation);
      ok("…and so is the check request", g[1]===c.check); });
    ok("the situation's draft stands in when the final version is missing, and the reply type is one of three",
      JSON.stringify(ctx.clean({draft:" D ",situation:"",replyType:"Message",summary:" s "}))==='{"sit":"D","summary":"s","replyType":"message"}' &&
      ctx.clean({draft:"D",situation:"",needsIt:false})===null && ctx.clean(null)===null && ctx.clean({situation:"S",replyType:"shout"}).replyType==="say");
    ok("…and an unknown result counts as the same mistake", ctx.res({result:"Dodged"})==="dodged" && ctx.res({result:"RIGHT"})==="right" && ctx.res({result:"maybe"})==="same" && ctx.res(null)==="same");
  });

  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  await b.close();
})();
