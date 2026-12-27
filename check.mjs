import {readRpc} from './rpc.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const base='https://hydra-agent-api-production.up.railway.app'
const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream','X-Hydra-Probe':'test','X-Hydra-Source':'github'}
const samples={
 business_research:{"expected":2,"records":[{"company":"Example Mills","country":"Exampleland","segment":"Distributor","grade":"Kraft reels","fit":"Lists packaging reels","website":"https://mills.example/","source":"https://mills.example/reels","contactSource":"https://mills.example/contact","contact":"office@mills.example","route":"Office","checked":"2025-01-03","question":"Which grades are imported?"},{"company":"Example Mills LLC","country":"Exampleland","segment":"Distributor","grade":"Kraft reels","fit":"Lists packaging reels","website":"https://mills.example/","source":"","contactSource":"https://mills.example/contact","contact":"sales@other.example","route":"Office","checked":"2025-01-03","question":"Which grades are imported?"}]},
 invoice_reconcile:{"currency":"EUR","purchaseOrder":[{"lineId":"1","sku":"A","quantity":2,"unitCents":350},{"lineId":"2","sku":"B","quantity":1,"unitCents":0}],"invoice":[{"lineId":"1","sku":"A","quantity":1,"unitCents":700}],"subtotalCents":700},
 supplier_prices:{"currency":"EUR","thresholdBps":500,"baseline":[{"sku":"A","unit":"box","unitCents":1000},{"sku":"B","unit":"each","unitCents":250}],"incoming":[{"sku":"A","unit":"box","unitCents":1050},{"sku":"B","unit":"case","unitCents":230}]},
 import_plan:{key:'sku',required:['units'],records:[{sku:'A',units:0},{sku:'A',units:0},{sku:'B',units:3},{sku:'B',units:4},{sku:'C',units:null}]},
 schema_drift:{baseline:[{units:4,region:'West',active:true}],incoming:[{units:'4',active:null,zone:'West'}]},
 quality:{group:'store',metric:'units',records:[{store:'North',units:3},{store:'North',units:3},{store:'South',units:null}]},
 audit:{key:'order',required:['region'],records:[{order:'T1',region:'EU'},{order:'T1',region:''}]},
 reconcile:{expected:[{id:'T1',cents:500},{id:'T2',cents:200}],actual:[{id:'T1',cents:450},{id:'T3',cents:250}]},
 analyze:{group:'store',metric:'units',records:[1,2,3,4,50].map(units=>({store:'West',units}))}
}
let sent=0
async function request(path,data,retry=true){
 if(sent>=27){
  console.log('Pausing 61 seconds for the free request limit.')
  await new Promise(resolve=>setTimeout(resolve,61000))
  sent=0
 }
 sent++
 const r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(15000),redirect:'error'})
 if(r.status===429&&retry){
  const seconds=Math.max(60,Number(r.headers.get('retry-after'))||60)
  if(seconds<=120){
   console.log('Waiting for the server request limit to reset.')
   await new Promise(resolve=>setTimeout(resolve,(seconds+1)*1000))
   sent=0
   return request(path,data,false)
  }
 }
 if(!r.ok)throw Error(path+' returned HTTP '+r.status+'. Check /agents for examples. No payment attempted.')
 const json=path==='/mcp'?await readRpc(r,data.id):await r.json()
 if(json.error||json.result?.isError)throw Error('Sample rejected at '+path)
 return json
}
async function rpc(path,method,params){
 const {result}=await request(path,{jsonrpc:'2.0',id:randomUUID(),method,params})
 return result
}
const selected=process.argv[2]||'all'
if(selected!=='all'&&!Object.hasOwn(samples,selected))throw Error('Choose business_research, invoice_reconcile, supplier_prices, import_plan, schema_drift, audit, reconcile, quality, analyze or all')
const tools=(await rpc('/mcp','tools/list',{})).tools
const missingZero={expected:[{id:'T1',cents:700},{id:'T2',cents:0}],actual:[{id:'T1',cents:700}]}
for(const [tool,input] of [...Object.entries(samples),['reconcile',missingZero]]){
 if(selected!=='all'&&tool!==selected)continue
 assert(tools.some(t=>t.name===tool))
 const rest=await request('/v1/'+tool,input)
 const mcp=await rpc('/mcp','tools/call',{name:tool,arguments:input})
 const a2a=await rpc('/a2a','message/send',{message:{kind:'message',role:'user',messageId:randomUUID(),parts:[{kind:'data',data:{tool,...input}}]}})
 assert.deepEqual(rest,mcp.structuredContent)
 assert.deepEqual(rest,a2a.parts[0].data)
 if(tool==='business_research')assert.deepEqual([rest.decision,rest.rows,rest.issueCount,rest.reviewCount,rest.truncated],['review',2,4,1,false])
 if(tool==='quality')assert.deepEqual(rest,{rows:3,missing:1,duplicates:1})
 if(tool==='audit')assert.deepEqual(rest.issues,[{row:2,missing:['region'],duplicateOf:1}])
 if(tool==='import_plan')assert.deepEqual(rest,{decision:'hold',insert:[1],skip:[{row:2,duplicateOf:1}],review:[{row:3,reason:'conflicting_id'},{row:4,reason:'conflicting_id'},{row:5,reason:'incomplete'}]})
 if(tool==='schema_drift'){
  assert.equal(rest.decision,'review')
  assert.deepEqual(rest.changes,[{field:'units',reason:'new_type',unexpected:['string']},{field:'region',reason:'removed'},{field:'active',reason:'lower_coverage',baselineFilled:1,incomingFilled:0},{field:'zone',reason:'added'}])
 }
 if(tool==='analyze')assert.equal(rest.groups[0].outliers,1)
 if(tool==='invoice_reconcile')assert.deepEqual([rest.decision,rest.changed,rest.missing,rest.subtotalMatches,rest.deltaCents],['hold',1,1,true,0])
 if(tool==='supplier_prices')assert.deepEqual([rest.decision,rest.flaggedIncreases,rest.unitChanges,rest.reviewCount],['review',1,1,2])
 if(input===missingZero){
  assert.deepEqual(rest,{balanced:false,matched:1,missing:1,extra:0,changed:0,deltaCents:0,
   differences:[{expectedRow:2,actualRow:null,deltaCents:0}],truncated:false})
  console.log('Missing zero-value order T2 detected. Hold for review.')
 }else if(tool==='reconcile')assert.deepEqual([rest.balanced,rest.deltaCents,rest.changed,rest.extra,rest.missing],[false,0,1,1,1])
 console.log(tool+' passed over REST, MCP and A2A',rest)
}