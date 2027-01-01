import assert from 'node:assert/strict';
import { PDFDocument, degrees } from 'pdf-lib';
import {getDocument,version} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {capturePoint,displayPoint,captureBox} from './pdf-anchor.mjs';
const doc=await PDFDocument.create();
const page=doc.addPage([2592,1728]);
page.setCropBox(47,82,2410,1530);
page.setRotation(degrees(90));
const task=getDocument({data:await doc.save()}); const input=await task.promise;
const p=await input.getPage(1);
assert.deepEqual(p.view,[47,82,2457,1612]);
assert.equal(p.rotate,90);
let cases=0,maxError=0;
const ref=p.getViewport({scale:1,rotation:0});
const base={left:10,top:10,width:2410,height:1530};
assert.deepEqual(capturePoint({clientX:10,clientY:10},base,ref),[47,1612]);
assert.throws(()=>capturePoint({clientX:8,clientY:22},base,ref));
assert.throws(()=>displayPoint([1,2],{...base,width:0},ref));
const box=captureBox({clientX:230,clientY:120},{clientX:340,clientY:200},base,ref);
assert.deepEqual(box.map(pair=>pair.map(n=>Math.round(n*1e9)/1e9)),[[267,1502],[377,1502],[377,1422],[267,1422]]);
for(const angle of [0,90,180,270]) for(const scale of [.25,1,2.5,8]) for(const css of [.71,1,1.4]){
 const v=p.getViewport({scale,rotation:(p.rotate+angle)%360});
 const r={left:-152.3,top:94.9,width:v.width*css,height:v.height*css};
 for(const xy of [...box,[1250.31,1034.125],[47,1612],[2457,82]]){
  const [x,y]=displayPoint(xy,r,v);
  const saved=JSON.parse(JSON.stringify(capturePoint({clientX:x+r.left,clientY:y+r.top},r,v)));
  const [a,b]=displayPoint(saved,base,ref);
  const err=Math.hypot(a-(xy[0]-47),b-(1612-xy[1]));
  maxError=Math.max(maxError,err); assert.ok(err<1e-6); cases++;
 }
}
console.log({pdfjs:version,cases,maxError});
await task.destroy();
