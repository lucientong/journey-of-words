import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {listen} from '../curation/serve.js'
import {loadProposal} from './project.js'

// Static snapshot in memory only. No workspace server, production path or disk export.
export function buildPreview(config,pin,immersive=false) {
  const panel=immersive?'stage/panel':'panel'
  const catalog=loadProposal(config,pin)
  const file=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const html=file('../curation/index.html').replace('本机策展核读','本机展览候选')
    .replace('<div id="workspace">',file(panel+'.html')+'<div id="workspace">')
  const routes=new Map([
    ['/',['text/html',html]],
    ['/reader.js',['text/javascript',file('../curation/reader.js')]],
    ['/reader.css',['text/css',file('../curation/reader.css')+file(panel+'.css')]],
    ['/exhibit.js',['text/javascript',file(panel+'.js')]],
    ['/catalog.json',['application/json',JSON.stringify(catalog)]],
    ['/land.svg',['image/svg+xml',file('../../assets/land.svg')]],
    ['/NOTICE.txt',['text/plain',file('../../assets/NOTICE.txt')]],
    ['/LICENSE',['text/plain',file('../../LICENSE')]]
  ])
  for(const module of ['globe','model','sphere'])
    routes.set('/'+module+'.js',['text/javascript',file('../../src/'+module+'.js')])
  return routes
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await listen(buildPreview('.local/config.json',process.argv[2]),4180)
  console.log('Local exhibit · http://127.0.0.1:4180/')
}
