(function(){
 const $=id=>document.getElementById(id), KEY="writetosin-voice-profile";
 const defaults={formality:70,warmth:55,confidence:65,complexity:60,expressiveness:45,variation:70};
 const presets={
  Academic:{formality:88,warmth:25,confidence:55,complexity:78,expressiveness:20,variation:55},
  Professional:{formality:78,warmth:48,confidence:78,complexity:62,expressiveness:35,variation:62},
  Conversational:{formality:28,warmth:88,confidence:58,complexity:32,expressiveness:58,variation:72},
  Creative:{formality:35,warmth:72,confidence:68,complexity:72,expressiveness:92,variation:92},
  Concise:{formality:60,warmth:38,confidence:82,complexity:38,expressiveness:15,variation:40},
  Persuasive:{formality:65,warmth:65,confidence:92,complexity:58,expressiveness:72,variation:76}
 };
 let selected="Academic";
 const sliders=[...document.querySelectorAll("[data-control]")];
 function values(){const o={};sliders.forEach(s=>o[s.dataset.control]=Number(s.value));return o}
 function apply(v){sliders.forEach(s=>{if(Number.isFinite(v[s.dataset.control]))s.value=v[s.dataset.control];});updateOutputs()}
 function updateOutputs(){sliders.forEach(s=>s.parentElement.querySelector("output").textContent=s.value+"%");}
 function choose(name){selected=name;document.querySelectorAll(".vs-preset").forEach(b=>b.classList.toggle("active",b.dataset.preset===name));apply(presets[name]);}
 document.querySelectorAll(".vs-preset").forEach(b=>b.addEventListener("click",()=>choose(b.dataset.preset)));
 sliders.forEach(s=>s.addEventListener("input",()=>{updateOutputs();selected="Custom";document.querySelectorAll(".vs-preset").forEach(b=>b.classList.remove("active"));}));
 $("saveVoice").addEventListener("click",()=>{try{localStorage.setItem(KEY,JSON.stringify({preset:selected,values:values(),custom:$("customVoice").value}));$("voiceSaved").textContent="Voice saved on this device.";}catch{$("voiceSaved").textContent="Could not save this voice in your browser.";}});
 $("resetVoice").addEventListener("click",()=>{choose("Academic");$("customVoice").value="";$("voiceSaved").textContent="Controls reset.";});
 try{const p=JSON.parse(localStorage.getItem(KEY)||"null");if(p){selected=p.preset||"Custom";apply(p.values||defaults);$("customVoice").value=p.custom||"";document.querySelectorAll(".vs-preset").forEach(b=>b.classList.toggle("active",b.dataset.preset===selected));}else choose("Academic");}catch{choose("Academic");}
 $("voiceInput").addEventListener("input",()=>{$("voiceCount").textContent=$("voiceInput").value.length+" / 5,000 characters";});
 function status(t,err){$("voiceStatus").textContent=t;$("voiceStatus").classList.toggle("err",!!err);}
 $("voiceRun").addEventListener("click",async()=>{
  const text=$("voiceInput").value.trim();if(!text){status("Add your draft before applying a voice.",true);$("voiceInput").focus();return;}
  if(text.length>5000){status("Your draft is over 5,000 characters.",true);return;}
  const {data:sess}=await db.auth.getSession();const token=sess.session?.access_token;
  if(!token){status("Please sign in to use Voice Studio.");$("authBtn").click();return;}
  const btn=$("voiceRun");btn.disabled=true;btn.textContent="Shaping your voice…";status("Applying your selected writing style. This may take a few seconds.");
  try{
   const response=await fetch("/api/humanize",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({text,style:"Standard",strength:"Medium",voice:{preset:selected,controls:values(),custom:$("customVoice").value.trim()}})});
   const data=await response.json().catch(()=>({}));
   if(response.status===403&&data.code==="LIMIT"){status("You've used your available rewrites. Your existing plan limits still apply.",true);}
   else if(response.status===401){status("Your session expired. Please sign in again.",true);}
   else if(!response.ok||!data.result){status(data.error||"Couldn't rewrite this text. Please try again.",true);}
   else{
    $("voiceOutput").value=data.result;$("copyVoice").disabled=false;$("replaceVoice").disabled=false;
    $("resultCount").textContent=(data.result.trim().match(/\S+/g)||[]).length+" words";
    status(data.warning||"Your new voice is ready. Compare it with your original before using it.",!!data.warning);
    try{await db.from("rewrites").insert({original:text,rewritten:data.result,tone:"Voice Studio · "+selected,strength:"Custom"});}catch(e){console.warn("History save skipped",e);}
    $("voiceOutput").scrollIntoView({behavior:"smooth",block:"center"});
   }
  }catch(e){status("Couldn't reach the server. Check your connection and try again.",true);}
  finally{btn.disabled=false;btn.innerHTML='Apply my voice <span aria-hidden="true">→</span>';}
 });
 $("copyVoice").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("voiceOutput").value);$("copyVoice").textContent="Copied";setTimeout(()=>$("copyVoice").textContent="Copy result",1600);}catch{status("Clipboard access was blocked. Select the result and copy it manually.",true);}});
 $("replaceVoice").addEventListener("click",()=>{$("voiceInput").value=$("voiceOutput").value;$("voiceCount").textContent=$("voiceInput").value.length+" / 5,000 characters";status("Your new draft is ready for another edit.");});
 updateOutputs();
})();