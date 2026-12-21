(function(){
 const $=id=>document.getElementById(id);
 const tabs=[[$("tabFlash"),$("flashPanel")],[$("tabAssign"),$("assignPanel")]];
 tabs.forEach(([btn,panel])=>btn.addEventListener("click",()=>{tabs.forEach(([b,p])=>{const active=b===btn;b.setAttribute("aria-selected",String(active));p.classList.toggle("st-hidden",!active);});}));
 function count(id,out){const el=$(id);$(out).textContent=el.value.length+" / 12,000 characters";}
 $("flashInput").addEventListener("input",()=>count("flashInput","flashCount"));
 $("assignInput").addEventListener("input",()=>count("assignInput","assignCount"));
 let cards=[];
 function setStatus(id,msg,error){$(id).textContent=msg;$(id).classList.toggle("error",!!error);}
 async function generate(tool){
  const isFlash=tool==="flashcards", input=$(isFlash?"flashInput":"assignInput"), status=$(isFlash?"flashStatus":"assignStatus"), button=$(isFlash?"makeFlash":"makeAssign"), result=$(isFlash?"flashResult":"assignResult");
  const text=input.value.trim();
  if(text.length<40){setStatus(status.id,"Please enter at least 40 characters of study material.",true);input.focus();return;}
  const {data,error}=await db.auth.getSession();
  const token=data.session?.access_token;
  if(error||!token){setStatus(status.id,"Please sign in to use Study Tools.");$("authBtn").click();return;}
  button.disabled=true;button.textContent=isFlash?"Creating your cards…":"Reviewing your assignment…";setStatus(status.id,"Working on your study material. This may take a few seconds.");result.classList.add("st-hidden");
  try{
   const response=await fetch("/api/study-tools",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({tool,text})});
   const data=await response.json().catch(()=>({}));
   if(response.status===401){setStatus(status.id,"Your session expired. Please sign in again.",true);}
   else if(response.status===403&&data.code==="LIMIT"){setStatus(status.id,"You've used your free preview. Premium access will unlock the full tool.",true);}
   else if(!response.ok||!data.result){setStatus(status.id,data.error||"Couldn't create this study material. Please try again.",true);}
   else{
    setStatus(status.id,data.access?.plan==="admin"?"Ready. Admin access is unlimited.":data.access?.premium?"Your Premium study material is ready.":"Your free preview is ready.");
    result.classList.remove("st-hidden");
    if(isFlash)renderCards(data.result);
    else renderAssignment(data.result,!!data.access?.premium);
   }
  }catch{setStatus(status.id,"Couldn't reach the server. Check your connection and try again.",true);}
  finally{button.disabled=false;button.textContent=isFlash?"Generate flashcards":"Analyse assignment";}
 }
 $("makeFlash").addEventListener("click",()=>generate("flashcards"));
 $("makeAssign").addEventListener("click",()=>generate("assignment"));
 function renderCards(data){
  cards=Array.isArray(data.cards)?data.cards:[];$("deckTitle").textContent=data.title||"Your flashcards";$("flashGrid").textContent="";
  cards.forEach((card,i)=>{const btn=document.createElement("button");btn.type="button";btn.className="st-flash";btn.setAttribute("aria-pressed","false");
   const label=document.createElement("small");label.textContent="CARD "+(i+1);
   const content=document.createElement("strong");content.textContent=card.question||"Review this concept";
   const hint=document.createElement("span");hint.textContent="Tap to reveal answer";
   btn.append(label,content,hint);btn.addEventListener("click",()=>{const shown=btn.dataset.shown==="true";btn.dataset.shown=String(!shown);btn.setAttribute("aria-pressed",String(!shown));content.textContent=shown?(card.question||"Review this concept"):(card.answer||"No answer available.");hint.textContent=shown?"Tap to reveal answer":"Tap to see question";});$("flashGrid").append(btn);
  });
  $("flashProgress").textContent="Select each card to reveal its answer. Try to answer before flipping.";
  $("cardCount").textContent=cards.length+" cards";
 }
 $("resetCards").addEventListener("click",()=>{renderCards({title:$("deckTitle").textContent,cards});});
 function renderAssignment(data,premium){
  const box=$("assignResult");box.textContent="";
  const title=document.createElement("h2");title.className="st-deck-title";title.textContent=data.title||"Your assignment plan";box.append(title);
  if(data.task_summary){const p=document.createElement("p");p.textContent=data.task_summary;box.append(p);}
  function section(heading,items,kind){
   if(!Array.isArray(items)||!items.length)return;
   const wrap=document.createElement("section");wrap.className="st-outline";const h=document.createElement("h3");h.textContent=heading;wrap.append(h);
   items.forEach(item=>{const article=document.createElement("article");
    if(typeof item==="string"){const p=document.createElement("p");p.textContent=item;article.append(p);}
    else{const h3=document.createElement("h3");h3.textContent=item.heading||item.concept||"Section";article.append(h3);if(item.purpose){const p=document.createElement("p");p.textContent=item.purpose;article.append(p);}if(item.explanation){const p=document.createElement("p");p.textContent=item.explanation;article.append(p);}if(Array.isArray(item.points)){const ul=document.createElement("ul");item.points.forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});article.append(ul);}}
    wrap.append(article);
   });box.append(wrap);
  }
  section("What the task requires",data.requirements);
  if(data.thesis_or_central_approach){const p=document.createElement("p");p.textContent="Suggested central approach: "+data.thesis_or_central_approach;box.append(p);}
  section("Suggested structure",data.outline);
  section("Research questions",data.research_questions);
  section("Concepts to understand",data.concepts_to_understand);
  section("Referencing checklist",data.referencing_checklist);
  section("Your next steps",data.next_steps);
  if(!premium){const note=document.createElement("p");note.className="st-premium-note";note.textContent="This is your free preview. Premium will unlock a fuller assignment breakdown, research guidance, concept explanations and referencing checks.";box.append(note);}
 }
})();