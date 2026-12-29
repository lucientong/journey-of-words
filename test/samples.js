import demo from './fixtures/atlas.json' with {type:'json'}

export function blank() {
  const d=structuredClone(demo)
  d.senses=[]
  d.forms=[]
  d.attestations=[]
  d.continuities=[]
  d.relations=[]
  d.evidence=d.evidence.filter(e=>e.kind==='context')
  delete d.evidence[0].date
  delete d.evidence[0].place
  return d
}

export function sparse() {
  const d=blank()
  const source=d.sources[0]
  source.url='https://archive.example.org/record#page-2'
  d.forms=[demo.forms[0]]
  d.senses=[demo.senses[0]]
  d.attestations=[{...demo.attestations[0],place:null}]
  d.evidence.push({...demo.evidence[0],translation:{zh:'虚构译文'}})
  return d
}

export function scale() {
  const d=sparse()
  d.senses=[]
  d.attestations=[]
  d.evidence=[]
  const date=year=>({...demo.attestations[0].date,lo:year,hi:year,label:String(year)})
  for(let i=0;i<30;i++) {
    d.senses.push({...demo.senses[0],id:'s.'+i,definition:{zh:'测试义项 '+i,en:'Test sense '+i}})
  }
  for(let i=0;i<300;i++){
    const id='a.'+(i+1),year=100+2*i
    d.evidence.push({...demo.evidence[0],id:'e.'+i,locator:'Synthetic '+i})
    d.attestations.push({...demo.attestations[0],id,senseId:'s.'+(i%30),date:date(year),
      place:{...demo.attestations[0].place,label:'P'+i,lon:(i*137)%360-180,lat:(i*39)%148-74},support:['e.'+i]})
    if(i%2===0){
      const ref='e.arg'+i
      d.evidence.push({...demo.evidence.find(x=>x.id==='e.loan'),id:ref,
        locator:'Synthetic argument '+i,note:'Synthetic mechanism '+i})
      d.relations.push({...demo.relations[0],id:'r.'+i,from:id,to:'a.'+(i+2),kind:'translation',
        support:[ref],date:date(year+1),geographicSupport:[]})
    }
  }
  return d
}
