const Database=require('better-sqlite3');const p=require('path');
const db=new Database(p.join(process.env.APPDATA,'GrowBuddy','growup.db'),{readonly:true});
const d=JSON.parse(db.prepare('select data from settings where id=1').get().data);
console.log(JSON.stringify(d.hardware.terminal.voiceTypes ?? null));
db.close();
