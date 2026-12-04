import { chromium } from '@playwright/test';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1280,height:720}});
await p.goto('http://127.0.0.1:4175/'); await p.waitForFunction(()=>window.__drGame,null,{timeout:120000}); await p.waitForTimeout(1500);
await p.evaluate(()=>{window.__drVisual('village5')}); await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(()=>{const r=window.__drRenderer; const names=[]; r.scene.traverse(o=>{if(/wheel|fan|watermill/i.test(o.name)) names.push(o.name)}); return {m:r.machineState(), names:names.slice(0,10), buildings:window.__drGame.slots.filter(s=>s.building).map(s=>s.building.type+':'+s.building.tier)};})));
await b.close();
