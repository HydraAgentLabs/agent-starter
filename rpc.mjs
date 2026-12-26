// Read one correlated JSON-RPC result. A streaming server may keep the socket open.
export async function readRpc(response, id, maxBytes = 2 ** 20) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const reader = response.body?.getReader()
  if (!reader) throw Error('Empty RPC response')
  const decoder = new TextDecoder('utf-8', {fatal:true})
  let bytes = 0, pending = '', lines = [], scanned = 0
  function parse(text) {
    let msg
    try { msg = JSON.parse(text) } catch { throw Error('Malformed RPC JSON') }
    if (!msg || msg.jsonrpc !== '2.0') throw Error('Invalid RPC envelope')
    if (msg.id !== id) return
    if (msg.error) throw Error('RPC failed (' + msg.error.code + ')')
    if (!Object.hasOwn(msg, 'result')) throw Error('Missing RPC result')
    return msg
  }
  try {
    if (!['application/json','text/event-stream'].includes(type)) throw Error('Unexpected RPC content type')
    while (true) {
      const {done,value} = await reader.read()
      bytes += value?.length ?? 0
      if (bytes > maxBytes) throw Error('RPC response too large')
      pending += decoder.decode(value,{stream:!done})
      if (type === 'application/json') {
        if (done) {
          const message = parse(pending)
          if (!message) throw Error('Unexpected RPC response ID')
          return message
        }
        continue
      }
      let start = 0
      let i = scanned
      for (; i<pending.length; i++) {
        const c = pending[i]
        if (c !== '\r' && c !== '\n') continue
        if (c === '\r' && i+1 === pending.length && !done) break
        const line = pending.slice(start,i)
        if (c === '\r' && pending[i+1] === '\n') i++
        start = i+1
        if (line === '' && lines.length) {
          const data = lines.join('\n')
          lines = []
          if (!data) continue
          const message = parse(data)
          if (message) return message
        } else if (line === 'data' || line.startsWith('data:')) {
          lines.push(line.slice(5).replace(/^ /,''))
        }
      }
      scanned = i - start
      pending = pending.slice(start)
      if (done) throw Error('Stream ended before matching RPC result')
    }
  } finally {
    reader.cancel().catch(()=>{})
    reader.releaseLock()
  }
}
