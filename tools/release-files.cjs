'use strict'
// This is packaging validation, not a substitute for the signed record and
// tested hashes. The v1 field order stays macOS first, Windows second.
const fs=require('node:fs'),assert=require('node:assert/strict')
function releaseFiles(version){
  const prefix='tripper-plugin-manager-'+version+'-'
  return [prefix+'macOS-universal.zip',prefix+'Windows-x64.exe']
}
function checkFile(name,data,version,build){
  const [mac,win]=releaseFiles(version)
  assert(data.length>=4&&data.length<=33554432,'Unexpected release file size')
  if(name===mac){
    assert.equal(data.readUInt32LE(0),0x04034b50,'Expected a macOS ZIP')
    return
  }
  assert.equal(name,win,'Unexpected Windows filename')
  assert(data.length>=512&&data.readUInt16LE(0)===0x5a4d,'Expected a Windows EXE')
  const pe=data.readUInt32LE(60)
  assert(pe>=64&&pe+264<=data.length&&data.readUInt32LE(pe)===0x4550&&
    data.readUInt16LE(pe+4)===0x8664&&data.readUInt16LE(pe+24)===0x20b&&
    data.readUInt16LE(pe+24+68)===2,'Expected an x64 GUI image')
  for(const id of ['ui/index.html','ui/assets/catalog.js','WebView2Loader.dll','Microsoft.Web.WebView2.Core.dll','app.config'])
    assert(data.includes('tripper/'+id),'Missing portable resource '+id)
  for(const value of ['tripper plugin manager',version+'.'+build])
    assert(data.includes(Buffer.from(value+'\0','utf16le')),'Wrong Windows product or build')
}
if(require.main===module){
  const [file,version,build]=process.argv.slice(2)
  checkFile(releaseFiles(version)[1],fs.readFileSync(file),version,build)
}
module.exports={releaseFiles,checkFile}
