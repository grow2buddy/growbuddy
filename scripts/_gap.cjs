const fs=require('fs');const cfg=JSON.parse(fs.readFileSync(process.env.APPDATA+'\\GrowBuddy\\cloud-sync.json','utf8'));
const url=(cfg.serverUrl||'').replace(/\/$/,'');
(async()=>{const r=await fetch(url+'/v1/voice/turns?limit=200',{headers:{Authorization:'Bearer '+cfg.deviceToken}});const j=await r.json();
const t=(j.turns||[]).slice().sort((a,b)=>new Date(a.at)-new Date(b.at));
let prev=null;
for(const x of t){const d=new Date(x.at);const gap=prev?Math.round((d-prev)/1000):0;prev=d;
console.log([d.toLocaleTimeString('zh-CN',{hour12:false}),String(gap).padStart(4)+'s',(x.transcript||'').slice(0,24).padEnd(24),'→',(x.reply||'').slice(0,22)].join(' '))}
})();
