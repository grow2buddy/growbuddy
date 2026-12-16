const BASE='https://growbuddy.xin-lai.com'
const invite='c7aec524'
const reg = await (await fetch(BASE+'/v1/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:`asr-${Date.now()}@example.com`,password:'password123',familyName:'ASR验收',deviceName:'pc',deviceId:'dev_'+Math.random().toString(36).slice(2,10),inviteCode:invite})})).json()
const token = reg.token
// 生成 1 秒 440Hz 正弦 WAV（无语音，只验证接口是否可达、鉴权与参数是否合法）
const rate=16000, n=rate
const buf=Buffer.alloc(44+n*2)
buf.write('RIFF',0); buf.writeUInt32LE(36+n*2,4); buf.write('WAVE',8); buf.write('fmt ',12)
buf.writeUInt32LE(16,16); buf.writeUInt16LE(1,20); buf.writeUInt16LE(1,22); buf.writeUInt32LE(rate,24)
buf.writeUInt32LE(rate*2,28); buf.writeUInt16LE(2,32); buf.writeUInt16LE(16,34); buf.write('data',36); buf.writeUInt32LE(n*2,40)
for(let i=0;i<n;i++) buf.writeInt16LE(Math.round(3000*Math.sin(2*Math.PI*440*i/rate)),44+i*2)
const r = await fetch(BASE+'/v1/voice/asr',{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+token},body:JSON.stringify({audio:buf.toString('base64')})})
console.log('asr', r.status, (await r.text()).slice(0,300))
