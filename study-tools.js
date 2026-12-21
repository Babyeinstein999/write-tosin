(function(){
 const $=id=>document.getElementById(id);
 const tabs=[[$("tabFlash"),$("flashPanel")],[$("tabAssign"),$("assignPanel")],[$("tabLearn"),$("learnPanel")]];
 tabs.forEach(([btn,panel])=>btn.addEventListener("click",()=>{tabs.forEach(([b,p])=>{const active=b===btn;b.setAttribute("aria-selected",String(active));p.classList.toggle("st-hidden",!active);});}));
 function count(id,out){const el=$(id);$(out).textContent=el.value.length+" / 12,000 characters";}
 $("flashInput").addEventListener("input",()=>count("flashInput","flashCount"));
 $("assignInput").addEventListener("input",()=>count("assignInput","assignCount"));
 const fileInput=$("assignFile"), dropZone=$("assignDropZone"), fileStatus=$("assignFileStatus");
 const MAX_FILE_BYTES=10*1024*1024, MAX_TEXT_LENGTH=12000;
 $("chooseAssignFile").addEventListener("click",()=>fileInput.click());
 fileInput.addEventListener("change",()=>{if(fileInput.files&&fileInput.files[0])loadAssignmentFile(fileInput.files[0]);});
 ["dragenter","dragover"].forEach(type=>dropZone.addEventListener(type,e=>{e.preventDefault();e.stopPropagation();dropZone.classList.add("is-dragging");}));
 ["dragleave","drop"].forEach(type=>dropZone.addEventListener(type,e=>{e.preventDefault();e.stopPropagation();dropZone.classList.remove("is-dragging");}));
 dropZone.addEventListener("drop",e=>{const file=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(file)loadAssignmentFile(file);});
 async function loadAssignmentFile(file){
  const ext=(file.name||"").toLowerCase().split(".").pop();
  if(file.size>MAX_FILE_BYTES){fileStatus.textContent="That file is larger than 10 MB. Please choose a smaller file.";fileStatus.classList.add("error");return;}
  if(!["pdf","docx","txt"].includes(ext)){fileStatus.textContent="Unsupported file type. Choose a PDF, Word (.docx) or text (.txt) file.";fileStatus.classList.add("error");return;}
  fileStatus.classList.remove("error");fileStatus.textContent="Reading "+file.name+"…";
  try{
   let extracted="";
   if(ext==="txt") extracted=await file.text();
   else if(ext==="docx"){
    if(!window.mammoth)throw new Error("The Word document reader could not load. Refresh the page and try again.");
    extracted=(await window.mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value||"";
   }else{
    if(!window.pdfjsLib)throw new Error("The PDF reader could not load. Refresh the page and try again.");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf=await window.pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise, pages=[];
    for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n),content=await page.getTextContent();pages.push(content.items.map(item=>item.str||"").join(" "));}
    extracted=pages.join("\n\n");
   }
   extracted=extracted.replace(/\u0000/g,"").trim();
   if(!extracted)throw new Error("No selectable text was found. Scanned PDFs and images need OCR; please use a text-based PDF or paste the instructions.");
   const clipped=extracted.length>MAX_TEXT_LENGTH;
   $("assignInput").value=extracted.slice(0,MAX_TEXT_LENGTH);count("assignInput","assignCount");
   fileStatus.textContent=clipped?"Loaded "+file.name+". Text was shortened to 12,000 characters; review it to ensure the key instructions are included.":"Loaded "+file.name+". Review or edit the text below before analysing it.";
  }catch(error){fileStatus.textContent=error.message||"Couldn't read that file. Please try another file or paste the text.";fileStatus.classList.add("error");}
  finally{fileInput.value="";}
 }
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
 // Learn with Tosin
 const learnInput=$("learnTopic"), learnStatus=$("learnStatus"), lessonResult=$("lessonResult");
 let LIB_KEY="writetosin_learning_library_guest", FOLDER_KEY="writetosin_learning_folders_guest";
 let savedLessons=[], folders=["General"], recorder=null, recordedUrl=null, recordingParts=[];
 function readStore(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return Array.isArray(v)?v:fallback;}catch{return fallback;}}
 function writeStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{$("learnSourceStatus").textContent="This browser could not save the library. The lesson is still available until you leave this page.";}}
 function learnMessage(msg,error=false){learnStatus.textContent=msg;learnStatus.classList.toggle("error",error);}
 learnInput.addEventListener("input",()=>count("learnTopic","learnCount"));
 $("learnFile").addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;const ext=file.name.toLowerCase().split(".").pop();$("learnSourceStatus").textContent="Reading "+file.name+"…";try{if(file.size>10*1024*1024)throw Error("Please choose a file smaller than 10 MB.");let value="";if(ext==="txt")value=await file.text();else if(ext==="docx"&&window.mammoth)value=(await window.mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value||"";else if(ext==="pdf"&&window.pdfjsLib){window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";const pdf=await window.pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,pages=[];for(let n=1;n<=pdf.numPages;n++){const p=await pdf.getPage(n),t=await p.getTextContent();pages.push(t.items.map(x=>x.str||"").join(" "));}value=pages.join("\n\n");}else throw Error("Choose a PDF, DOCX or TXT file. Refresh if the document reader did not load.");value=value.replace(/\u0000/g,"").trim();if(!value)throw Error("No selectable text was found. Scanned PDFs need OCR; paste the text instead.");learnInput.value=(learnInput.value.trim()?learnInput.value.trim()+"\n\n":"")+"Study material from "+file.name+":\n"+value;learnInput.value=learnInput.value.slice(0,12000);count("learnTopic","learnCount");$("learnSourceStatus").textContent="Added "+file.name+". Review the extracted text before creating your lesson.";}catch(err){$("learnSourceStatus").textContent=err.message||"Could not read this file.";}finally{e.target.value="";}});
 $("blankNote").addEventListener("click",()=>{learnInput.value="";count("learnTopic","learnCount");learnInput.focus();$("learnSourceStatus").textContent="Blank note ready. Write your topic, question or notes above.";});
 $("addYoutube").addEventListener("click",()=>{$("youtubePanel").classList.toggle("st-hidden");$("youtubeUrl").focus();});
 $("saveYoutube").addEventListener("click",()=>{const url=$("youtubeUrl").value.trim();if(!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)){$("learnSourceStatus").textContent="Please enter a valid YouTube video link.";return;}$("youtubeUrl").dataset.savedUrl=url;$("learnSourceStatus").textContent="Video added. Transcript is optional — Tosin can study the public video directly. Add notes above if you want to give extra context.";$("youtubePanel").classList.add("st-hidden");});
 $("startRecording").addEventListener("click",async()=>{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){$("learnSourceStatus").textContent="Audio recording is not supported by this browser.";return;}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});recordingParts=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>{if(e.data.size)recordingParts.push(e.data);};recorder.onstop=()=>{const blob=new Blob(recordingParts,{type:recorder.mimeType||"audio/webm"});if(recordedUrl)URL.revokeObjectURL(recordedUrl);recordedUrl=URL.createObjectURL(blob);$("recordingPlayback").src=recordedUrl;$("recordingPlayback").classList.remove("st-hidden");$("recordingStatus").textContent="Recording ready to play. It has not been transcribed.";stream.getTracks().forEach(t=>t.stop());};recorder.start();$("recordingPanel").classList.remove("st-hidden");$("stopRecording").disabled=false;$("recordingStatus").textContent="Recording…";$("startRecording").disabled=true;}catch{$("learnSourceStatus").textContent="Microphone access was blocked. Allow microphone access in your browser and try again."; }});
 $("stopRecording").addEventListener("click",()=>{if(recorder&&recorder.state!=="inactive"){recorder.stop();$("stopRecording").disabled=true;$("startRecording").disabled=false;}});
 $("discardRecording").addEventListener("click",()=>{if(recorder&&recorder.state!=="inactive")recorder.stop();if(recordedUrl)URL.revokeObjectURL(recordedUrl);recordedUrl=null;$("recordingPlayback").removeAttribute("src");$("recordingPlayback").classList.add("st-hidden");$("recordingPanel").classList.add("st-hidden");$("recordingStatus").textContent="Recording discarded.";});
 $("newFolder").addEventListener("click",()=>{const name=prompt("Name your folder:");if(!name||!name.trim())return;const clean=name.trim().slice(0,40);if(!folders.includes(clean))folders.push(clean);writeStore(FOLDER_KEY,folders);renderLibrary();});
 async function createLesson(){const topic=learnInput.value.trim();const youtubeUrl=$("youtubeUrl").dataset.savedUrl||"";if(topic.length<40&&!youtubeUrl){learnMessage("Enter at least 40 characters, or add a public YouTube video link. A transcript is optional.",true);learnInput.focus();return;}const {data,error}=await db.auth.getSession(),token=data.session?.access_token;if(error||!token){learnMessage("Please sign in to create a lesson.");$("authBtn").click();return;}const button=$("makeLesson");button.disabled=true;button.textContent="Building your lesson…";learnMessage("Tosin is preparing your lesson…");lessonResult.classList.add("st-hidden");try{const response=await fetch("/api/study-tools",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({tool:"lesson",text:topic||"Please create a clear, structured lesson from the attached YouTube video. Explain its main ideas, important details and examples, and create knowledge-check questions.",youtubeUrl})});const data=await response.json().catch(()=>({}));if(response.status===401)learnMessage("Your session expired. Please sign in again.",true);else if(response.status===403&&data.code==="LIMIT")learnMessage("You've used your free lesson preview. Premium access will unlock more learning sessions.",true);else if(!response.ok||!data.result)learnMessage(data.error||"Couldn't create the lesson. Please try again.",true);else{learnMessage(data.access?.plan==="admin"?"Your lesson is ready. Admin access is unlimited.":data.access?.premium?"Your Premium lesson is ready.":"Your free lesson preview is ready.");renderLesson(data.result);const lesson={id:Date.now(),title:data.result.title||topic.slice(0,70)||"YouTube lesson",topic,content:data.result,folder:folders[0]||"General",created:new Date().toISOString(),youtubeUrl};savedLessons.unshift(lesson);savedLessons=savedLessons.slice(0,50);writeStore(LIB_KEY,savedLessons);renderLibrary();}}catch{learnMessage("Couldn't reach the server. Check your connection and try again.",true);}finally{button.disabled=false;button.textContent="Create my lesson";}}
 $("makeLesson").addEventListener("click",createLesson);
 function renderLesson(data){lessonResult.textContent="";const h=document.createElement("h2");h.className="st-deck-title";h.textContent=data.title||"Your lesson";lessonResult.append(h);if(data.introduction){const p=document.createElement("p");p.textContent=data.introduction;lessonResult.append(p);}(data.sections||[]).forEach((s,i)=>{const article=document.createElement("article");article.className="st-outline";const sh=document.createElement("h3");sh.textContent=(i+1)+". "+(s.heading||"Lesson section");article.append(sh);if(s.explanation){const p=document.createElement("p");p.textContent=s.explanation;article.append(p);}if(s.example){const p=document.createElement("p");p.textContent="Example: "+s.example;article.append(p);}if(Array.isArray(s.key_points)){const ul=document.createElement("ul");s.key_points.forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});article.append(ul);}lessonResult.append(article);});if(Array.isArray(data.knowledge_check)&&data.knowledge_check.length){const wrap=document.createElement("section");wrap.className="st-outline";const title=document.createElement("h3");title.textContent="Check your understanding";wrap.append(title);data.knowledge_check.forEach((q,i)=>{const item=document.createElement("article"),question=document.createElement("p"),details=document.createElement("details"),summary=document.createElement("summary"),answer=document.createElement("p");question.textContent=(i+1)+". "+q.question;summary.textContent="Reveal answer";answer.textContent=q.answer||"";details.append(summary,answer);item.append(question,details);wrap.append(item);});lessonResult.append(wrap);}if(data.summary){const p=document.createElement("p");p.textContent="In short: "+data.summary;lessonResult.append(p);}lessonResult.classList.remove("st-hidden");}
 function renderLibrary(){const list=$("lessonLibrary"),folderList=$("folderList");list.textContent="";folderList.textContent="";folders.forEach(folder=>{const b=document.createElement("button");b.type="button";b.className="st-folder";b.textContent=folder+" ("+savedLessons.filter(x=>x.folder===folder).length+")";b.addEventListener("click",()=>{list.textContent="";savedLessons.filter(x=>x.folder===folder).forEach(addLessonRow);if(!list.children.length)list.textContent="No lessons in this folder yet.";});folderList.append(b);});if(!savedLessons.length){list.textContent="Your saved lessons will appear here.";return;}savedLessons.forEach(addLessonRow);}
 function addLessonRow(lesson){const row=document.createElement("article");row.className="st-lesson-row";const info=document.createElement("div"),title=document.createElement("strong"),date=document.createElement("small");title.textContent=lesson.title;date.textContent="Saved "+new Date(lesson.created).toLocaleDateString()+" · "+lesson.folder;info.append(title,date);const open=document.createElement("button");open.type="button";open.className="st-source-button";open.textContent="Open";open.addEventListener("click",()=>{renderLesson(lesson.content);learnInput.value=lesson.topic;count("learnTopic","learnCount");learnMessage("Lesson reopened from your learning library.");});const del=document.createElement("button");del.type="button";del.className="st-source-button";del.textContent="Delete";del.addEventListener("click",()=>{savedLessons=savedLessons.filter(x=>x.id!==lesson.id);writeStore(LIB_KEY,savedLessons);renderLibrary();});row.append(info,open,del);$("lessonLibrary").append(row);}
 (async function initLibrary(){try{const session=await db.auth.getSession(),uid=session.data?.session?.user?.id||"guest";LIB_KEY="writetosin_learning_library_"+uid;FOLDER_KEY="writetosin_learning_folders_"+uid;savedLessons=readStore(LIB_KEY,[]);folders=readStore(FOLDER_KEY,["General"]);}catch{}renderLibrary();})();

})();