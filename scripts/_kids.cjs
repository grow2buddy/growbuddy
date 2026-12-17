const path=require('path');const Database=require('better-sqlite3');
const d=new Database(path.join(process.env.APPDATA,'GrowBuddy','growup.db'),{readonly:true});
const s=JSON.parse(d.prepare('select data from settings where id=1').get().data);
console.log('children:',(s.children||[]).map(c=>c.id+':'+c.name).join(', '));
console.log('activeChildId:',s.activeChildId);
console.log('terminal:',JSON.stringify(s.settings&&s.settings.hardware&&s.settings.hardware.terminal));
const vp=(s.settings&&s.settings.voiceprint)||{};
console.log('voiceprint keys:',Object.keys(vp).join(','),'profiles:',JSON.stringify(vp.profiles||vp.voices||{}).slice(0,300));
console.log('rows children table:',d.prepare('select count(*) c from children').get().c, d.prepare('select id,name from children').all());
