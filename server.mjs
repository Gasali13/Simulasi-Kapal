import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css'}
createServer(async(req,res)=>{
 let path=req.url.split('?')[0]
 if(path==='/')path='/index.html'
 try{
  if(!/^\/(vendor\/)?[\w.-]+\.(js|mjs|html|css)$/.test(path))throw Error()
  const data=await readFile(new URL('.'+path,import.meta.url))
  res.writeHead(200,{'Content-Type':types[path.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-cache'})
  res.end(data)
 }catch{res.writeHead(404);res.end()}
}).listen(5174,'127.0.0.1',()=>console.log('http://127.0.0.1:5174/'))

