// Local review only. Never write the conventional site or overwrite a prior snapshot.
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,lstatSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {buildPreview} from './build.js'

const digest=(text,encoding='hex')=>createHash('sha256').update(text).digest(encoding)
const uri=(type,text)=>'data:'+type+';base64,'+Buffer.from(text).toString('base64')

export function offline(config,pin) {
  const routes=buildPreview(config,pin)
  const body=key=>routes.get(key)[1]
  // Inline only known first-party modules. The browser still evaluates native
  // ES modules. Review data is an inert JSON block, never executable source.
  function moduleURI(path){
    return uri('text/javascript',body(path).replace(/from '\.\/(sphere|globe|model)\.js'/g,
      (_,name)=>"from '"+moduleURI('/'+name+'.js')+"'"))
  }
  const entry=body('/reader.js').replace("import('/exhibit.js')",()=>"import('"+moduleURI('/exhibit.js')+"')")
  const css=body('/reader.css')
  const data=body('/catalog.json').replaceAll('<','\\u003c')
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; "+
    "style-src 'sha256-"+digest(css,'base64')+"'; script-src 'sha256-"+digest(entry,'base64')+"' data:"
  const html=body('/')
    .replace('<head>',()=>'<head><meta http-equiv="Content-Security-Policy" content="'+policy+
      '"><meta name="referrer" content="no-referrer"><meta http-equiv="x-dns-prefetch-control" content="off">')
    .replace('<link rel="stylesheet" href="/reader.css">',()=>'<style>'+css+'</style>')
    .replace('<script type="module" src="/reader.js"></script>',()=>
      '<script type="application/json" id="snapshot">'+data+'</script><script type="module">'+entry+'</script>')
    .replace('src="/land.svg"',()=>'src="'+uri('image/svg+xml',body('/land.svg'))+'"')
    .replace('href="/NOTICE.txt"','href="./NOTICE.txt"')
    .replace('href="/"','href="./index.html"')
  return new Map([['index.html',html],['NOTICE.txt',body('/NOTICE.txt')],['LICENSE',body('/LICENSE')]])
}

export function saveSnapshot(config,pin){
  const files=offline(config,pin)
  mkdirSync('.local',{recursive:true,mode:0o700})
  if(!lstatSync('.local').isDirectory()) throw Error('Expected local directory')
  const dir=mkdtempSync('.local/exhibit-')
  const lines=[]
  for(const [file,bytes] of files){
    writeFileSync(dir+'/'+file,bytes,{mode:0o600,flag:'wx'})
    lines.push(digest(bytes)+'  '+file)
  }
  writeFileSync(dir+'/SHA256SUMS',lines.join('\n')+'\n',{mode:0o600,flag:'wx'})
  return dir
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(saveSnapshot('.local/config.json',process.argv[2]))
