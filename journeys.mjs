import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const base = 'https://hydra-agent-api-production.up.railway.app'
const routes = {
  clean: ['audit', {csv:'name,city\n Ada , London\nAda,London', required:['name'], deduplicate:true}],
  validate: ['schema_drift', {text:'{"region":"EU","active":true}'}],
  duplicates: ['import_plan', {values:['A01','B08','A01']}],
  stats: ['analyze', {values:[12,18,19,24,32,89]}]
}

async function post(path, body, status = 200, source = 'github') {
  const response = await fetch(base + path, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json','X-Hydra-Probe':'test','X-Hydra-Source':source},
    body:JSON.stringify(body)
  })
  assert.equal(response.status, status, path + ' returned HTTP ' + response.status)
  assert.equal(response.headers.has('payment-required'), status === 402)
  return response.json()
}

async function trial(name) {
  const [target, input] = routes[name]
  const quote = await post('/v1/' + name, input, 402)
  assert.equal(quote.mode, 'devnet')
  const t = quote.freeTrial
  const path = '/v1/' + target
  assert.equal(t.method, 'POST')
  assert.equal(t.name, target)
  assert.equal(t.url, base + path)
  assert.equal(t.headers['X-Hydra-Source'], 'quote-trial')
  // Only send the supplied synthetic example to the fixed free path with fresh headers.
  const result = await post(path, t.body, 200, 'quote-trial')
  assert(!result.error)
  if (target === 'analyze') assert(result.groups.length > 0)
  else if (target === 'audit') assert.equal(result.ready, false)
  else assert.equal(result.decision, target === 'import_plan' ? 'hold' : 'review')
  console.log(name, '402 ->', target, '200', result.decision ?? (target === 'audit' ? 'ready=' + result.ready : 'groups ' + result.groups.length))
}

async function tasks() {
  const rpc = (method, params) => post('/a2a', {jsonrpc:'2.0', id:randomUUID(), method, params})
  const send = async metadata => (await rpc('message/send', {
    metadata, message:{kind:'message',role:'user',messageId:randomUUID(),
      parts:[{kind:'text',text:'Run the reconcile example'}]}
  })).result
  const direct = await send()
  assert.equal(direct.kind, 'message')
  assert.equal(direct.metadata.hydra.poll, false)
  assert(direct.parts.some(p => p.data?.tool === 'reconcile'))

  // Deliberately use a fictional unknown ID once to exercise recovery.
  const {error} = await rpc('tasks/get', {id:'synthetic-invalid-id'})
  assert.equal(error.code, -32001)
  assert.equal(error.data.retryable, false)
  const task = await send({hydraTask:true})
  assert.equal(task.kind, 'task')
  assert.equal(task.status.state, 'completed')
  assert(task.id && task.artifacts.length)
  const read = await rpc('tasks/get', {id:task.id})
  assert.deepEqual(read.result, task)
  const invalid = await rpc('tasks/get', {id:task.id,historyLength:-1})
  assert.equal(invalid.error.code, -32602)
  const pair = await Promise.all([send({hydraTask:true}),send({hydraTask:true})])
  assert.equal(new Set([task.id,...pair.map(t=>t.id)]).size,3)
  await Promise.all(pair.map(async t=>{
    assert.equal(t.kind,'task')
    assert.deepEqual((await rpc('tasks/get',{id:t.id})).result,t)
  }))
  console.log('Concurrent task reads and invalid history length passed')
  console.log('Direct response, unknown ID recovery and completed task retrieval passed')
}

const choice = process.argv[2] ?? 'all'
if (choice === 'all') {
  for (const name of Object.keys(routes)) await trial(name)
  await tasks()
} else if (choice === 'tasks') await tasks()
else if (Object.hasOwn(routes, choice)) await trial(choice)
else throw Error('Choose clean, validate, duplicates, stats, tasks or all')
