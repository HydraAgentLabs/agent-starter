import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const base='https://hydra-agent-api-production.up.railway.app'
const input={group:'store',metric:'units',records:[
  {store:'North',units:3},{store:'North',units:3},{store:'South',units:null}
]}
const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream','X-Hydra-Probe':'test'}
async function call(protocol,method,params){
  const res=await fetch(base+'/'+protocol,{method:'POST',headers,redirect:'error',
    signal:AbortSignal.timeout(15000),body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
  if(!res.ok)throw Error(protocol+' HTTP '+res.status)
  const {result,error}=await res.json()
  if(error||result?.isError)throw Error(protocol+' rejected the sample')
  return result
}
const expected={rows:3,missing:1,duplicates:1}
const mcp=await call('mcp','tools/call',{name:'quality',arguments:input})
assert.deepEqual(mcp.structuredContent,expected)
console.log('MCP passed',mcp.structuredContent)
const a2a=await call('a2a','message/send',{message:{kind:'message',role:'user',messageId:randomUUID(),
  parts:[{kind:'data',data:{tool:'quality',...input}}]}})
assert.deepEqual(a2a.parts[0].data,expected)
console.log('A2A passed',a2a.parts[0].data)
