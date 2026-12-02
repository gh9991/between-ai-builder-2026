// "New record arrives" demo: the new record is built into the map from the start, so the demo opens without a reload.
// Until the demo is opened (INC_ON false) the map stops at the step before the record (LAST() in memory.js) and the
// pages, stories and files are the year-end ones; incSet(true) puts the updated ones in, incSet(false) the year-end ones back.
let INC_ON=false;
const INC_SWAP=[]; // [object, key, year-end value, updated value]
D.recs[INC.id]=INC.rec;
for(const p of INC.projects){
  D.projs.find(x=>x.name===p.name).steps.push(p.step);
  const pages=D.pages[p.name]=D.pages[p.name]||{};
  for(const e of p.events)if(e.page)INC_SWAP.push([pages,e.id,pages[e.id],{as_of:e.page.as_of,prompt:e.page.prompt,md:e.page.md}]);
  INC_SWAP.push([D.projStories,p.name,D.projStories[p.name],{as_of:p.story.as_of,prompt:p.story.prompt,md:p.story.md}]);
}
if(INC.okf)for(const f of INC.okf.files)if(f.kind==='events'||f.kind==='projects')INC_SWAP.push([D.okf,f.path,D.okf[f.path],f.text]);
function incSet(on){INC_ON=on;for(const [o,k,old,now] of INC_SWAP){const v=on?now:old;if(v===undefined)delete o[k];else o[k]=v}}
