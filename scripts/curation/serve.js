import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { loadCatalog } from './catalog.js'

export function preview(configPath,pin,port=0) {
  // Verify before binding. Only the projected snapshot enters this server.
  const catalog=JSON.stringify(loadCatalog(configPath,pin))
  const file=name=>readFileSync(new URL(name,import.meta.url))
  const routes=new Map([
    ['/', ['text/html',file('index.html')]],
    ['/reader.js',['text/javascript',file('reader.js')]],
    ['/reader.css',['text/css',file('reader.css')]],
    ['/catalog.json',['application/json',catalog]]
  ])
  return listen(routes,port)
}

export function listen(routes,port) {
  const server=createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const h=req.headers
    res.setHeaders(new Headers({
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'X-DNS-Prefetch-Control':'off','Referrer-Policy':'no-referrer',
      'Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; "+(routes.has('/land.svg')?"img-src 'self'; ":"")+"script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    }))
    if (req.method!=='GET' || h.host!==host || (h.origin && h.origin!=='http://'+host) ||
        (h['sec-fetch-site'] && !['none','same-origin'].includes(h['sec-fetch-site'])) ||
        (req.url==='/catalog.json' && h['x-local-reader']!=='1')) return res.writeHead(403).end()
    const route=routes.get(req.url)
    if (!route) return res.writeHead(req.url==='/favicon.ico'?204:404).end()
    res.writeHead(200,{'Content-Type':route[0]+'; charset=utf-8'}).end(route[1])
  })
  return new Promise((resolve,reject)=>{
    server.on('error',reject)
    server.listen(port,'127.0.0.1',()=>resolve(server))
  })
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  await preview('.local/config.json',process.argv[2],4176)
  console.log('Local curatorial preview · http://127.0.0.1:4176')
}
