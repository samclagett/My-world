const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const fs=require('fs');
  const jobs=[['icon.svg',512,'preview-512.png'],['icon.svg',32,'preview-32.png'],['icon.svg',16,'preview-16.png']].concat(process.argv.slice(2).map(s=>s.split(':')).map(([f,n,o])=>[f,+n,o]));
  for (const [f,n,o] of jobs){
    const svg=fs.readFileSync('/tmp/logo/'+f,'utf8').replace(/width="\d+" height="\d+"/,`width="${n}" height="${n}"`);
    await p.setViewportSize({width:n,height:n});
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await p.screenshot({path:'/tmp/logo/'+o,omitBackground:true,clip:{x:0,y:0,width:n,height:n}});
  }
  await b.close();
})();
