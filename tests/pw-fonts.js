/* The same Playwright, with one change: the page's Google Fonts come from a copy on this computer.
   Why (26 Oct): on a slow network, the first page load of each test file waited 4 to 7 seconds for the fonts,
   longer than the tests' 4-second limit, so a few checks failed at random. The first run fetches the real font
   files once into .font-cache/; after that every page gets the same bytes at once. Nothing else changes.
   run-all.sh uses it through PW (and PW_REAL, if you pointed PW at another Playwright install). */
const pw=require(process.env.PW_REAL||'playwright');
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const DIR=path.join(__dirname,'.font-cache');
const FONTS=/^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const KEEP=['content-type','access-control-allow-origin','timing-allow-origin'];

async function serve(route){
  const url=route.request().url(), f=path.join(DIR,crypto.createHash('sha1').update(url).digest('hex'));
  try{
    if(fs.existsSync(f+'.json')){
      const h=JSON.parse(fs.readFileSync(f+'.json','utf8'));
      return await route.fulfill({status:200, headers:h, body:fs.readFileSync(f)});
    }
    const r=await route.fetch(), body=await r.body(), all=r.headers(), h={};
    KEEP.forEach(k=>{ if(all[k]) h[k]=all[k]; });
    if(r.status()===200){
      fs.mkdirSync(DIR,{recursive:true});
      fs.writeFileSync(f,body); fs.writeFileSync(f+'.json',JSON.stringify(h));   /* the .json last: it means "complete" */
    }
    return await route.fulfill({status:r.status(), headers:h, body});
  }catch(e){ return route.continue().catch(()=>{}); }
}

const launch=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async function(...a){
  const b=await launch(...a), done=new WeakSet();
  const add=async c=>{ if(!done.has(c)){ done.add(c); await c.route(FONTS,serve); } return c; };
  const newContext=b.newContext.bind(b), newPage=b.newPage.bind(b);
  b.newContext=async(...o)=>add(await newContext(...o));
  b.newPage=async(...o)=>{ const p=await newPage(...o); await add(p.context()); return p; };
  return b;
};
module.exports=pw;
