// v51 (Siyy, 2 Nov: "The 2 in 'Last 2,000 words' looks like 8, also the F in 'Pick a situation you'd actually find
// yourself in' looks like A"). Two fixes to the pixel font (Pixelify Sans):
// ① no joined letters: the font draws "fi" as one shape that reads as "A", so the page turns common ligatures off;
// ② digits come from Lexend: a font family "SS Digits" covers only 0 to 9 and comes first in --f-pixel, so every
//    letter is still the pixel font and every digit is Lexend.
// The checks measure real text widths in the browser, so they fail if a font is missing or a ligature comes back.
const {chromium}=require(process.env.PW||'playwright');
const fs=require('fs'), path=require('path');
const ok=(label,cond)=>{console.log((cond?"PASS ":"FAIL ")+label); if(!cond) process.exitCode=1;};
const MOCKFILE=process.argv[2]||'preview-mock.html';
const APP=process.argv[3]||'../app/scene-and-say.html';
const near=(a,b)=>Math.abs(a-b)<0.05;

(async()=>{
  /* ---------- part 1: the style sheet (no browser) ---------- */
  console.log('— The style sheet —');
  const src=fs.readFileSync(APP,'utf8');
  const face=(src.match(/@font-face\{[^}]*font-family:"SS Digits"[^}]*\}/)||[""])[0];
  ok("a font family \"SS Digits\" is declared", face.length>0);
  ok("it covers the digits 0 to 9 and nothing else", /unicode-range:\s*U\+0030-0039\s*[;}]/i.test(face));
  ok("its file is Lexend from Google Fonts (the same reading font)", /src:url\(https:\/\/fonts\.gstatic\.com\/s\/lexend\/[^)]+\.woff2\)/.test(face));
  ok("it takes every weight the page uses (300 to 700)", /font-weight:\s*(\d+)\s+(\d+)/.test(face) && +face.match(/font-weight:\s*(\d+)\s+(\d+)/)[1]<=300 && +face.match(/font-weight:\s*(\d+)\s+(\d+)/)[2]>=700);
  ok("--f-pixel starts with \"SS Digits\", then Pixelify Sans", /--f-pixel:\s*"SS Digits",\s*"Pixelify Sans"/.test(src));

  /* ---------- part 2: the page ---------- */
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
  const errs=[];
  const section=async(name,fn)=>{ console.log('— '+name+' —'); try{ await fn(); }catch(e){ ok('section ran to the end ('+String(e.message).split('\n')[0].slice(0,90)+')', false); } };
  const p=await b.newPage({viewport:{width:1100,height:900}});
  p.on('pageerror',e=>errs.push(e.message)); p.setDefaultTimeout(5000);
  const u='file://'+(path.isAbsolute(MOCKFILE)?MOCKFILE:process.cwd()+'/'+MOCKFILE);
  await p.goto('about:blank'); await p.goto(u);
  await p.evaluate(()=>{ localStorage.clear(); localStorage.setItem('ss.occupation','MES consultant'); localStorage.setItem('__mockdb','{}'); });
  await p.goto(u+'#db'); await p.reload(); await p.waitForTimeout(700);
  const fonts=async()=>p.evaluate(async()=>{ await Promise.all(['400 15px "Pixelify Sans"','600 46px "Pixelify Sans"','500 15px "SS Digits"','600 46px "SS Digits"','500 15px Lexend','600 46px Lexend']
    .map(f=>document.fonts.load(f,'f2').catch(()=>null))); await document.fonts.ready; return true; });
  await fonts();
  /* the width of a text in the font of an element (its size, weight, letter spacing and ligature setting), or in another family */
  const W=(sel,text,fam)=>p.evaluate(([sel,text,fam])=>{ const el=document.querySelector(sel); if(!el) return -1; const cs=getComputedStyle(el), s=document.createElement('span');
    s.style.cssText='position:absolute;left:-9999px;top:0;white-space:pre';
    ['fontSize','fontWeight','fontStyle','letterSpacing','fontVariantLigatures'].forEach(k=>{ s.style[k]=cs[k]; });
    s.style.fontFamily=fam||cs.fontFamily; s.textContent=text; document.body.appendChild(s); const w=s.getBoundingClientRect().width; s.remove(); return w; },[sel,text,fam]);
  const LEDE='#v-themes .pagehead .lede';

  await section("Practice title: \"find\" reads f-i-n-d", async()=>{
    ok("the title still says \"Pick a situation you'd actually find yourself in.\"", /actually find yourself in/.test(await p.textContent(LEDE)));
    ok("the title is still in the pixel font", await p.evaluate(s=>/Pixelify Sans/.test(getComputedStyle(document.querySelector(s)).fontFamily),LEDE));
    ok("joined letters are off for the title", await p.evaluate(s=>/no-common-ligatures|none/.test(getComputedStyle(document.querySelector(s)).fontVariantLigatures),LEDE));
    const whole=await W(LEDE,"find"), parts=(await W(LEDE,"f"))+(await W(LEDE,"ind"));
    ok("\"find\" is as wide as \"f\" and \"ind\" side by side, so no letters are joined ("+whole.toFixed(1)+" / "+parts.toFixed(1)+")", whole>0 && near(whole,parts));
    const fi=await W(LEDE,"fi"), fParts=(await W(LEDE,"f"))+(await W(LEDE,"i"));
    ok("the same for \"fi\" alone ("+fi.toFixed(1)+" / "+fParts.toFixed(1)+")", fi>0 && near(fi,fParts));
  });

  await section("Buttons and fields take it too", async()=>{
    const lig=await p.evaluate(()=>[...document.querySelectorAll('button.btn,.chip,input,textarea')].slice(0,40).map(e=>getComputedStyle(e).fontVariantLigatures));
    ok("every button, chip and field has joined letters off ("+lig.length+")", lig.length>=5 && lig.every(v=>/no-common-ligatures|none/.test(v)));
  });

  await section("Digits come from Lexend, letters stay pixel", async()=>{
    await p.click('#nav-patterns'); await p.waitForTimeout(600); await fonts();
    const CHIP='#pat-range .chip[data-r="win"]';
    ok("the first time button still says \"Last 2,000 words\"", (await p.textContent(CHIP)).trim()==="Last 2,000 words");
    const fam=await p.evaluate(s=>getComputedStyle(document.querySelector(s)).fontFamily,CHIP);
    ok("the time buttons use the pixel font with \"SS Digits\" first ("+fam.slice(0,40)+"…)", /^"?SS Digits"?,\s*"?Pixelify Sans/.test(fam));
    const dChip=await W(CHIP,"2000"), dLex=await W(CHIP,"2000","Lexend"), dPix=await W(CHIP,"2000",'"Pixelify Sans"');
    ok("\"2000\" on a time button is exactly as wide as in Lexend ("+dChip.toFixed(1)+" / "+dLex.toFixed(1)+")", dChip>0 && near(dChip,dLex));
    ok("… and not as wide as in the pixel font, so the digits really changed ("+dPix.toFixed(1)+")", !near(dChip,dPix));
    const all="0123456789", aChip=await W(CHIP,all), aLex=await W(CHIP,all,"Lexend");
    ok("all ten digits are Lexend ("+aChip.toFixed(1)+" / "+aLex.toFixed(1)+")", aChip>0 && near(aChip,aLex));
    const lChip=await W(CHIP,"Last words"), lPix=await W(CHIP,"Last words",'"Pixelify Sans"'), lLex=await W(CHIP,"Last words","Lexend");
    ok("the letters are still the pixel font ("+lChip.toFixed(1)+" / "+lPix.toFixed(1)+")", lChip>0 && near(lChip,lPix) && !near(lChip,lLex));
    const big=await W(LEDE,"2025"), bigLex=await W(LEDE,"2025","Lexend");
    ok("digits in a big title (a scene title can have a time or a year) are Lexend too", big>0 && near(big,bigLex));
    const btn=await p.evaluate(()=>{ const b=document.querySelector('button.btn'); return b ? getComputedStyle(b).fontFamily : ""; });
    ok("main buttons get the same font list", /^"?SS Digits"?,\s*"?Pixelify Sans/.test(btn));
    ok("reading text is unchanged: Lexend first", await p.evaluate(()=>/^"?Lexend/.test(getComputedStyle(document.body).fontFamily)));
  });

  ok("no page errors ("+errs.slice(0,2).join(" | ")+")", errs.length===0);
  await b.close();
})();
