'use strict'
// Shared between the two desktop apps. Keep the original SVG as the master.
// npm ci --prefix tools/windows-start --ignore-scripts
// node tools/windows-start/flipper-logo.cjs [--check]
const {createCanvas,loadImage}=require('@napi-rs/canvas')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const assets=path.resolve(__dirname,'../../assets')
const source=fs.readFileSync(path.join(assets,'flipper.svg'),'utf8')
const target=path.join(assets,'flipper.png')

async function main(){
  // 28 CSS px at 4x. Rasterize another 8x larger and halve in steps so the
  // thin gaps and counters get area coverage, even on a standard DPI screen.
  const width=322,height=112
  assert(source.includes('viewBox="0 0 1231.60 428.40"'))
  const svg=source.replace(/width="\d+" height="\d+"/,'width="2576" height="896"')
  let image=await loadImage(Buffer.from(svg))
  assert(image.width===width*8&&image.height===height*8)
  for(const scale of [4,2,1]){
    const canvas=createCanvas(width*scale,height*scale)
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingEnabled=true
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    image=canvas
  }
  const png=image.toBuffer('image/png')
  if(process.argv.includes('--check'))assert(png.equals(fs.readFileSync(target)),'Regenerate assets/flipper.png from the SVG master')
  else fs.writeFileSync(target,png)
  console.log('PASS flipper wordmark · 2576×896 → 322×112')
}
main().catch(err=>{console.error(err);process.exitCode=1})
