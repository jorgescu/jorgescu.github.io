const fs=require('node:fs'),F=require('./yee.js')
const limits=require('../studies/criteria.json')
const runs=JSON.parse(fs.readFileSync(0,'utf8'))
if(!Array.isArray(runs)||runs.length>10)throw Error('Batch limit')
console.log(JSON.stringify(runs.map(p=>({...F.run(p,limits),
  ...(p.kind==='cavity'?{sweep:F.sweep(p,limits)}:{})}))))
