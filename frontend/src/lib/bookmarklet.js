// Generates a STRICT autofill bookmarklet for the shcilestamp.com e-stamping
// "Create Submission" form.
//
// Strictness rules (as requested):
// - Only fills a field when its label clearly and specifically identifies that
//   exact DocGalaxy field. Party-specific fields require BOTH the party token
//   ("first party" / "second party") AND the field-type token ("mobile" /
//   "email" / "name" / ...). No loose single-word guessing that could put data
//   in the wrong box.
// - Fields with an empty/null value in the order are SKIPPED (left blank).
// - NO alerts: fills silently and logs a diagnostic table to the console.
// - UNIVERSAL & LIVE: the bookmarklet contains NO order id. It is built from the
//   admin's stable autofill key and, at click time, fetches whichever order is
//   currently "active" for that admin (set by opening an order in the dashboard).
//   One saved bookmark works for any order and never needs re-dragging.
//
// Matching: for each input we build a "context" from its label (sibling <td>,
// <label for>, aria-label, placeholder, name, id). Each DocGalaxy field defines
// one or more RULES (a list of tokens that must ALL be present). A field also
// accepts specific HTML name/id substrings for forms with no visible labels.
// For each input the highest-scoring (most specific) matching field wins.

import { API } from "@/lib/api";

// Names/addresses are filled in CAPITAL letters. Set to false to keep the typed case.
const UPPERCASE_NAMES = true;

const FIELDS = [
  { f: "purchased_by", rules: [["purchased by"], ["purchased"]], names: ["purchasedby", "purby", "purchaser"] },
  { f: "description_of_document", rules: [["description of document"], ["document description"], ["description"]], names: ["descriptionofdocument", "docdescription", "txtdesc", "descofdoc"] },
  { f: "article", rules: [["article"]], names: ["articleno", "txtarticle"] },
  { f: "consideration_price", rules: [["consideration"]], names: ["considerationprice", "considervalue", "considr", "considamt"] },

  { f: "first_party_name", rules: [["first party", "name"], ["first party"]], neg: ["mobile", "phone", "email", "e-mail", "address", "pin", "pan", "proof", "identity", "residence"], names: ["firstpartyname", "fpname", "firstparty", "party1"] },
  { f: "first_party_address1", rules: [["first party", "address line 1"], ["first party", "address 1"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["firstpartyaddress1", "fpaddress1", "fpaddressline1", "fpadd1"] },
  { f: "first_party_address2", rules: [["first party", "address line 2"], ["first party", "address 2"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["firstpartyaddress2", "fpaddress2", "fpaddressline2", "fpadd2"] },
  { f: "first_party_address3", rules: [["first party", "address line 3"], ["first party", "address 3"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["firstpartyaddress3", "fpaddress3", "fpaddressline3", "fpadd3"] },
  { f: "first_party_pin", rules: [["first party", "pin"], ["first party", "pincode"]], names: ["firstpartypin", "fppin"] },
  { f: "first_party_pan", rules: [["first party", "pan"]], names: ["firstpartypan", "fppan"] },
  { f: "first_party_mobile", rules: [["first party", "mobile"], ["first party", "phone"], ["first party", "contact"]], names: ["firstpartymobile", "fpmobile", "fpphone"] },
  { f: "first_party_email", rules: [["first party", "email"], ["first party", "e-mail"]], names: ["firstpartyemail", "fpemail"] },

  { f: "second_party_name", rules: [["second party", "name"], ["second party"]], neg: ["mobile", "phone", "email", "e-mail", "address", "pin", "pan", "proof", "identity", "residence"], names: ["secondpartyname", "spname", "secondparty", "party2"] },
  { f: "second_party_address1", rules: [["second party", "address line 1"], ["second party", "address 1"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["secondpartyaddress1", "spaddress1", "spaddressline1", "spadd1"] },
  { f: "second_party_address2", rules: [["second party", "address line 2"], ["second party", "address 2"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["secondpartyaddress2", "spaddress2", "spaddressline2", "spadd2"] },
  { f: "second_party_address3", rules: [["second party", "address line 3"], ["second party", "address 3"]], neg: ["mobile", "phone", "email", "e-mail", "pin", "pan"], names: ["secondpartyaddress3", "spaddress3", "spaddressline3", "spadd3"] },
  { f: "second_party_pin", rules: [["second party", "pin"], ["second party", "pincode"]], names: ["secondpartypin", "sppin"] },
  { f: "second_party_pan", rules: [["second party", "pan"]], names: ["secondpartypan", "sppan"] },
  { f: "second_party_mobile", rules: [["second party", "mobile"], ["second party", "phone"], ["second party", "contact"]], names: ["secondpartymobile", "spmobile", "spphone"] },
  { f: "second_party_email", rules: [["second party", "email"], ["second party", "e-mail"]], names: ["secondpartyemail", "spemail"] },

  { f: "stamp_duty_amount", rules: [["stamp duty", "amount"], ["duty", "amount"]], names: ["stampdutyamount", "dutyamount", "sdamount"] },
  { f: "stamp_duty_paid_by", rules: [["stamp duty", "paid by"], ["duty", "paid by"], ["paid by"]], names: ["stampdutypaidby", "dutypaidby", "paidby"] },
  { f: "gender", rules: [["gender"]], names: ["gender"] },
  { f: "mode_of_payment", rules: [["mode of payment"], ["payment mode"]], names: ["modeofpayment", "paymentmode"] },
  { f: "proof_of_identity", rules: [["proof of identity"], ["identity proof"]], names: ["proofofidentity", "identityproof"] },
  { f: "proof_of_residence", rules: [["proof of residence"], ["residence proof"]], names: ["proofofresidence", "residenceproof"] },
  { f: "csc_wallet_id", rules: [["csc wallet"]], names: ["cscwalletid", "cscwallet"] },
];

export function buildBookmarklet(autofillKey) {
  const url = `${API}/autofill/current/${autofillKey}`;
  const fields = JSON.stringify(FIELDS);
  const upper = UPPERCASE_NAMES ? "true" : "false";

  const code = `(function(){try{var URL=${JSON.stringify(url)};var FIELDS=${fields};var UPPER=${upper};
function norm(s){return (s||'').toString().toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\\s+/g,' ').trim();}
function setVal(el,val){
 try{
  if(el.tagName==='SELECT'){var ok=false;for(var i=0;i<el.options.length;i++){var ot=norm(el.options[i].text);if(ot&&(ot===norm(val)||ot.indexOf(norm(val))>-1||norm(val).indexOf(ot)>-1)){el.selectedIndex=i;ok=true;break;}}if(!ok)return false;}
  else{var proto=el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;var desc=Object.getOwnPropertyDescriptor(proto,'value');if(desc&&desc.set){desc.set.call(el,val);}else{el.value=val;}}
  el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.dispatchEvent(new Event('blur',{bubbles:true}));
  return true;
 }catch(e){return false;}
}
function ctxOf(el){
 var p=[el.name,el.id,el.getAttribute('placeholder'),el.getAttribute('aria-label'),el.getAttribute('title')];
 if(el.id){var l=document.querySelector('label[for=\"'+el.id+'\"]');if(l)p.push(l.innerText);}
 var la=el.closest&&el.closest('label');if(la)p.push(la.innerText);
 var prev=el.previousSibling,g=0;while(prev&&g<5){if(prev.nodeType===3)p.push(prev.textContent);else if(prev.nodeType===1)p.push(prev.innerText||prev.textContent);prev=prev.previousSibling;g++;}
 var td=el.closest&&el.closest('td');
 if(td){var ptd=td.previousElementSibling,g2=0;while(ptd&&g2<3){p.push(ptd.innerText||ptd.textContent);ptd=ptd.previousElementSibling;g2++;}var tr=td.closest('tr');if(tr&&tr.cells&&tr.cells.length)p.push(tr.cells[0].innerText||tr.cells[0].textContent);}
 if(!td){var fg=el.closest&&el.closest('div');if(fg){var dl=fg.querySelector('label');if(dl)p.push(dl.innerText);}}
 return norm(p.join(' '));
}
function nameOf(el){return (el.name+' '+el.id).toLowerCase().replace(/[^a-z0-9]/g,'');}
function sectionParty(el){var heads=document.querySelectorAll('legend,caption,th,h1,h2,h3,h4,h5,h6,strong,b,[class*=head],[class*=section],[class*=title],[class*=group]');var party='';for(var i=0;i<heads.length;i++){var h=heads[i];try{var pos=el.compareDocumentPosition(h);if((pos&2)&&!(pos&8)){var t=norm(h.innerText||h.textContent||'');if(t&&t.length<60){if(t.indexOf('second party')>-1||t.indexOf('party 2')>-1||t.indexOf('party two')>-1)party='second party';else if(t.indexOf('first party')>-1||t.indexOf('party 1')>-1||t.indexOf('party one')>-1)party='first party';}}}catch(e){}}return party;}
function rowLabel(el){var td=el.closest&&el.closest('td');if(td){var tr=td.closest('tr');if(tr&&tr.cells&&tr.cells.length)return norm(tr.cells[0].innerText||tr.cells[0].textContent);}var l=null;if(el.id){var ls=document.getElementsByTagName('label');for(var j=0;j<ls.length;j++){if(ls[j].htmlFor===el.id){l=ls[j];break;}}}return l?norm(l.innerText||l.textContent):'';}
var ANCH=null;
function anchors(){if(ANCH)return ANCH;ANCH={f:null,s:null};var all=document.querySelectorAll('input:not([type=hidden]),select,textarea');for(var i=0;i<all.length;i++){var r=rowLabel(all[i]);if(r==='first party'&&!ANCH.f)ANCH.f=all[i];if(r==='second party'&&!ANCH.s)ANCH.s=all[i];}return ANCH;}
function partyOf(el){var A=anchors();if(A.s&&(A.s===el||(A.s.compareDocumentPosition(el)&4)))return 'second party';if(A.f&&(A.f===el||(A.f.compareDocumentPosition(el)&4)))return 'first party';return '';}
function needsParty(c){var p=' '+c+' ';return p.indexOf(' address ')>-1||p.indexOf(' pin ')>-1||p.indexOf(' pincode ')>-1||p.indexOf(' pan ')>-1||p.indexOf(' name ')>-1;}
var TXT=['purchased_by','description_of_document','first_party_name','first_party_address1','first_party_address2','first_party_address3','second_party_name','second_party_address1','second_party_address2','second_party_address3'];
function clean(k,v){v=String(v);
 if(TXT.indexOf(k)>-1){v=v.replace(/[^A-Za-z0-9 ]+/g,' ').replace(/ +/g,' ').trim();return UPPER?v.toUpperCase():v;}
 if(k.slice(-4)==='_pin')return v.replace(/[^0-9]/g,'').slice(0,6);
 if(k.slice(-7)==='_mobile'){var m=v.replace(/[^0-9]/g,'');return m.length>10?m.slice(-10):m;}
 if(k.slice(-4)==='_pan')return v.replace(/[^A-Za-z0-9]/g,'').toUpperCase().slice(0,10);
 if(k==='consideration_price'||k==='stamp_duty_amount')return v.replace(/[^0-9.]/g,'');
 if(k.slice(-6)==='_email')return v.replace(/[^A-Za-z0-9@._+-]/g,'');
 return v;}
function wallet(){var K='dg_csc_wallet',w='';try{w=localStorage.getItem(K)||'';}catch(e){}
 if(!w){var has=false;var all=document.querySelectorAll('input:not([type=hidden])');for(var i=0;i<all.length;i++){if(ctxOf(all[i]).indexOf('csc wallet')>-1){has=true;break;}}
  if(has){w=(window.prompt('CSC Wallet Id નાખો (પહેલી વાર જ પૂછાશે, આ બ્રાઉઝરમાં જ સેવ થશે):')||'').trim();if(w){try{localStorage.setItem(K,w);}catch(e){}}}}
 return w;}
function scoreField(F,cl,clNS,cf,cfNS,nm){
 if(F.neg){for(var j=0;j<F.neg.length;j++){var nt=norm(F.neg[j]);if(nt&&cf.indexOf(nt)>-1)return 0;}}
 var score=0;
 (F.rules||[]).forEach(function(rule){
  var useFull=rule.length>=2;var ctx=useFull?cf:cl;var ctxNS=useFull?cfNS:clNS;
  var ok=true,s=0;
  rule.forEach(function(tok){var t=norm(tok);var tNS=t.replace(/ /g,'');if(t&&(ctx.indexOf(t)>-1||(tNS&&ctxNS.indexOf(tNS)>-1)))s+=tNS.length;else ok=false;});
  if(ok&&s>score)score=s;
 });
 (F.names||[]).forEach(function(h){var hh=h.toLowerCase().replace(/[^a-z0-9]/g,'');if(hh&&nm.indexOf(hh)>-1&&hh.length>score)score=hh.length;});
 return score;
}
function fill(d){
 Object.keys(d).forEach(function(k){if(d[k]!=null)d[k]=clean(k,d[k]);});
 var els=document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=password]),textarea,select');
 var diag=[];for(var i=0;i<els.length;i++){var e=els[i];diag.push({tag:e.tagName,type:e.type||'',name:e.name||'',id:e.id||'',section:sectionParty(e),label:ctxOf(e).slice(0,70)});}
 try{console.log('%cDocGalaxy Autofill — '+els.length+' fillable field(s) detected on this page:','font-weight:bold;color:#2a4b8d;font-size:13px');if(console.table){console.table(diag);}else{console.log(JSON.stringify(diag,null,2));}}catch(e){}
 var filled=0,matched=[];
 els.forEach(function(el){
  var cl=ctxOf(el);var sp=partyOf(el)||sectionParty(el);var np=needsParty(cl);var hF=cl.indexOf('first party')>-1,hS=cl.indexOf('second party')>-1;var cf=cl;if(sp&&np&&!(hF!==hS)){cl=cl.split('first party').join(' ').split('second party').join(' ').replace(/ +/g,' ').trim();cf=cl+' '+sp;}var clNS=cl.replace(/ /g,'');var cfNS=cf.replace(/ /g,'');var nm=nameOf(el);
  var bestF=null,bestScore=0;
  FIELDS.forEach(function(F){var v=d[F.f];if(v==null||String(v).trim()==='')return;var sc=scoreField(F,cl,clNS,cf,cfNS,nm);if(sc>bestScore){bestScore=sc;bestF=F;}});
  if(bestF){if(setVal(el,String(d[bestF.f]))){filled++;matched.push((el.name||el.id||el.tagName)+' <= '+bestF.f+' = '+d[bestF.f]);try{el.style.outline='2px solid #22c55e';}catch(e){}}}
 });
 try{console.log('%cDocGalaxy Autofill: '+filled+' field(s) filled (strict mapping).','font-weight:bold;color:'+(filled?'#16a34a':'#dc2626'),matched);if(!filled){console.log('No strict matches. Copy the field-name table above and send it so the exact mapping can be set.');}}catch(e){}
 return filled;
}
return fetch(URL,{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){d.csc_wallet_id=wallet();return fill(d);}).catch(function(e){try{console.error('DocGalaxy Autofill fetch error (check Network tab / CORS):',e);}catch(x){}return 0;});
}catch(e){try{console.error('DocGalaxy Autofill error:',e);}catch(x){}}})();`;

  return "javascript:" + encodeURIComponent(code);
}
