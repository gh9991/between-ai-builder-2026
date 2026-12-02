// People in the search: a name finds the person, and the panel shows the person's OKF file (people/<name>.md)
// with links to the projects and events whose records they are in. PEOPLE comes from people-data.js.
// The people files describe the memory at its latest date, so people are offered only when the time line is there.
(function(){
  if(typeof PEOPLE==='undefined')return;
  const atEnd=()=>g===LAST();
  const projIndex=slug=>D.projs.findIndex(P=>slugOf(P.name)===slug);
  function showPerson(person,raw){
    stop();picked=null;det();
    const B=$('det');$('stage').classList.add('hasdet');B.hidden=false;B.textContent='';
    const x=el('button','x','✕');x.setAttribute('aria-label','Close');x.onclick=()=>{$('stage').classList.remove('hasdet');B.hidden=true;dirty=true};
    const hd=el('div','hd');B.append(hd);
    hd.append(x,el('p','lab detail-type','Person'),el('h2','',person.name),el('div','rt',person.role));
    hd.append(okfSwitch(raw,'Page',v=>showPerson(person,v)));
    if(raw){B.append(okfView(person.md,person.path));B.scrollTop=0;dirty=true;return}
    const body=person.md.replace(/^---\n[\s\S]*?\n---\n?/,''),lines=body.split('\n').filter(l=>/^- \[/.test(l));
    B.append(el('p','lab sec','In the records of'));
    if(!lines.length)B.append(el('div','rt','No project or event so far.'));
    lines.forEach(line=>{
      const links=[...line.matchAll(/\[([^\]]+)\]\(\.\.\/(projects|events)\/([a-z0-9-]+)\.md\)/g)],first=links[0];
      if(!first||first[2]!=='projects')return;
      const p=projIndex(first[3]);if(p<0)return;
      const pb=el('button','row');pb.append(el('div','rt','Project · '+(links.length-1)+' event'+(links.length===2?'':'s')),el('div','ti',first[1]));
      pb.onclick=()=>{selectProject(p);picked={p,proj:true};det()};B.append(pb);
      links.slice(1).forEach(l=>{const m=l[3].match(/-w(\d+)$/);if(!m)return;const e='W'+m[1];
        const eb=el('button','row person-ev');eb.append(el('div','ti',l[1]));eb.onclick=()=>go(p,e,null);B.append(eb)});
    });
    B.scrollTop=0;dirty=true;
  }
  const base=searchAll;
  searchAll=function(){
    base();
    const q=$('q').value.trim().toLowerCase(),out=$('res');if(q.length<2||!atEnd())return;
    const tk=q.split(/\s+/);
    PEOPLE.filter(P=>tk.every(t=>P.name.toLowerCase().includes(t))).slice(0,6).reverse().forEach(P=>{
      const b=el('button','hit person-hit');b.append(el('div','rt','Person · '+P.role));const t=el('div','ti');t.append(marked(P.name,tk));b.append(t);
      b.onclick=()=>{out.hidden=true;showPerson(P,false)};out.hidden=false;out.prepend(b)});
  };
})();
