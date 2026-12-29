import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { files } from './files.js'
import { pathToFileURL } from 'node:url'

export function serve(port = 0) {
  const types = {html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml'}
  const server = createServer(async (req,res) => {
    const name = req.url.split('?')[0].slice(1) || 'index.html'
    if (!files.includes(name)) return res.writeHead(404).end()
    try {
      const bytes = await readFile('dist/'+name)
      res.writeHead(200, {
        'Content-Type': (types[name.split('.').pop()] || 'text/plain')+'; charset=utf-8',
        'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'
      }).end(bytes)
    } catch { res.writeHead(404).end() }
  })
  return new Promise((resolve,reject) => {
    server.on('error',reject)
    server.listen(port,'127.0.0.1',()=>resolve(server))
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await serve(4173)
  console.log('http://127.0.0.1:4173')
}
