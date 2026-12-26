import test from 'node:test'
import assert from 'node:assert/strict'
import {readRpc} from './rpc.mjs'
const json = '{"jsonrpc":"2.0","id":9,"result":{"label":"café"}}'
const response = (body,type='text/event-stream')=>new Response(body,{headers:{'content-type':type+'; charset=utf-8'}})
test('JSON, wrong ID, wrong media and malformed payload',async()=>{
  assert.equal((await readRpc(response(json,'application/json'),9)).result.label,'café')
  await assert.rejects(readRpc(response(json,'application/json'),8),/ID/)
  await assert.rejects(readRpc(response(json,'text/html'),9),/content type/)
  await assert.rejects(readRpc(response('data: {bad}\n\n'),9),/Malformed/)
})
test('SSE split UTF-8, comments, other responses, notifications, multiple data lines and cancellation',async()=>{
  for(const nl of ['\n','\r\n','\r']){
    let cancelled=false
    const text=[': ping','','data: {"jsonrpc":"2.0","method":"notifications/progress"}','','data: '+json.replace('"id":9','"id":3'),'','event: message','data: {"jsonrpc":"2.0",','data: "id":9,"result":{"label":"café"}}','','',': next'].join(nl)
    const stream=new ReadableStream({start(c){for(const b of new TextEncoder().encode(text))c.enqueue(Uint8Array.of(b))},cancel(){cancelled=true}})
    assert.deepEqual(await readRpc(response(stream),9),JSON.parse(json))
    assert(cancelled)
  }
})
test('reject partial events, RPC errors, oversized replies and transport interruptions',async()=>{
  await assert.rejects(readRpc(response('data: '+json+'\n'),9),/ended/)
  await assert.rejects(readRpc(response('data: {"jsonrpc":"2.0","id":9,"error":{"code":-32602}}\n\n'),9),/32602/)
  await assert.rejects(readRpc(response('data: '+json+'\n\n'),9,12),/too large/)
  await assert.rejects(readRpc(response(new ReadableStream({start(c){c.error(Error('interrupted'))}})),9),/interrupted/)
})

test('stalled event stream propagates timeout', async()=>{
  const stream=new ReadableStream({
    start(controller){
      controller.enqueue(new TextEncoder().encode(': heartbeat\n\n'))
      setTimeout(()=>controller.error(new DOMException('deadline','TimeoutError')),10)
    }
  })
  await assert.rejects(readRpc(response(stream),9),{name:'TimeoutError'})
})
