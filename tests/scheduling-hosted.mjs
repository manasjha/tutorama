/* Run against the dedicated synthetic staging database only. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createServerClient } from "@supabase/ssr";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const app = "https://tutorama-staging.onrender.com";
const backend = "https://cghwisxsgnaxfrfeuaxm.supabase.co";
const accounts = JSON.parse(fs.readFileSync(process.env.TUTORAMA_TEST_ACCOUNTS,"utf8"));
async function checked(p) { const r=await p; assert.ifError(r.error); return r.data; }
(async()=>{
  const clients=accounts.map(()=> {
    const cookies=new Map();
    const client=createServerClient(backend,process.env.TUTORAMA_TEST_PUBLIC_KEY,{
      cookies:{getAll:()=>[...cookies.values()],setAll:v=>v.forEach(c=>cookies.set(c.name,c))}
    });
    return {client,cookies};
  });
  for(let i=0;i<clients.length;i++){
    const c=clients[i].client;
    await checked(c.auth.signInWithPassword(accounts[i]));
    for(const [save_mode,payload] of [
      ["1",{student_name:"Synthetic TC learner",grade:"6",board:"CBSE"}],
      ["2",{subjects:[{subject:"Mathematics",current_expertise:"grade_level",desired_challenge:"balanced"}]}],
      ["3",{learning_goals:["Strengthen fundamentals"]}]
    ]) await checked(c.rpc("save_learning_profile",{save_mode,payload}));
    const topics=await checked(c.from("active_curriculum_topics").select("*").eq("board","CBSE").eq("grade","6").eq("subject","Mathematics"));
    const saved=await checked(c.from("booking_drafts").select("*").eq("status","active").maybeSingle());
    const config=await checked(c.from("active_booking_estimate_config").select("version").single());
    const draft=await checked(c.rpc("save_booking_draft",{payload:{id:saved?.id??null,revision:saved?.revision??null,
      configVersion:config.version,requestId:randomUUID(),subject:"Mathematics",topicIds:[topics[0].id],
      objective:"revision",expertise:"grade_level",challenge:"balanced",context:"TC22 integration",complete:true}}));
    clients[i].draftId=draft.id;
    clients[i].schedule=(operation,payload={})=>checked(c.rpc("booking_schedule",{draft_id:draft.id,operation,payload:{requestId:randomUUID(),...payload}}));
    clients[i].state=await clients[i].schedule("save_address",{label:"TC home",line1:"Synthetic street",pincode:"560102",city:"Bengaluru",state:"Karnataka"});
  }
  const [a,b]=clients;
  const slot=a.state.slots.find(s=>s.available&&a.state.slots.some(t=>t.available&&Date.parse(t.start)===Date.parse(s.start)+90*60000));
  assert.ok(slot,"Expected an available 90-minute test window");
  const reserve=(c,start)=>c.schedule("reserve",{start,addressId:c.state.addressId,revision:c.state.revision});
  const result=await Promise.all([reserve(a,slot.start),reserve(b,slot.start)]);
  assert.equal(result.filter(s=>s.hold).length,1,"TC29 at most one winner");
  const winner=result[0].hold?a:b, loser=winner===a?b:a;
  winner.state=result.find(s=>s.hold);
  console.log("PASS TC29 parallel cross-account reservations");
  for(const minutes of [30,60]){
    const r=await reserve(loser,new Date(Date.parse(slot.start)+minutes*60000).toISOString());
    assert.equal(r.hold,null,"TC30 gap violation");
  }
  const boundary=await reserve(loser,new Date(Date.parse(slot.start)+90*60000).toISOString());
  assert.ok(boundary.hold,"TC30 next grid start beyond shared buffer");
  await loser.schedule("release",{holdId:boundary.hold.id});
  console.log("PASS TC30 occupied 30/60-minute starts rejected, 90-minute start accepted");
  const pu=new URL(process.env.HTTPS_PROXY||process.env.https_proxy||process.env.HTTP_PROXY);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"],
    proxy:{server:pu.origin,username:decodeURIComponent(pu.username),password:decodeURIComponent(pu.password)}});
  try{
    const context=await browser.newContext({viewport:{width:320,height:740}});
    await context.addCookies([...winner.cookies.values()].map(({name,value})=>({name,value,url:app})));
    const page=await context.newPage();page.setDefaultTimeout(30000);
    await page.goto(app+"/classes/schedule/address");
    await page.getByRole("heading",{name:"Meet your recommended tutor"}).waitFor();
    const button=page.getByRole("button",{name:"Request another tutor",exact:true});
    await button.click();
    const heading=page.getByRole("heading",{name:"Request another tutor",exact:true});
    await heading.waitFor();
    const position=await heading.boundingBox();
    const focused=await heading.evaluate(el=>document.activeElement===el);
    console.log(JSON.stringify({TC22_formTop:position.y,viewport:740,focused}));
    if(process.env.REPRO_ONLY==="1"){
      assert.ok(position.y>=0&&position.y<740&&focused,"TC22 form opens outside viewport without focus");
      return;
    }
    assert.ok(position.y>=0&&position.y<740&&focused,"TC22 visible focused form");
    await page.getByLabel("Preferred contact method").selectOption("call");
    await page.getByLabel("Phone number").fill("1");
    await page.getByLabel("Remarks (optional)").fill("Synthetic alternative tutor request");
    await page.getByRole("button",{name:"Send request",exact:true}).click();
    await page.getByRole("alert").waitFor();
    assert.ok((await winner.schedule("state")).hold,"Error must retain hold");
    assert.equal(await page.getByLabel("Remarks (optional)").inputValue(),"Synthetic alternative tutor request");
    await page.getByLabel("Preferred contact method").selectOption("email");
    const owner=accounts[clients.indexOf(winner)];
    await page.getByLabel("Email address").fill(owner.email);
    await page.getByRole("button",{name:"Send request",exact:true}).dblclick();
    await page.getByText(/We’ll get back to you within 24 hours/).waitFor();
    const released=await winner.schedule("state");
    assert.equal(released.hold,null);
    assert.equal(released.addressId,winner.state.addressId);
    const draft=await checked(winner.client.from("booking_drafts").select("subject,current_step").eq("id",winner.draftId).single());
    assert.equal(draft.subject,"Mathematics");
    console.log("PASS TC22/TC33 visible form, contact choice, error recovery, remarks, confirmation, release and preserved draft/address");
    const newHold=await reserve(winner,slot.start);assert.ok(newHold.hold);
    fs.writeFileSync("/tmp/tc31-hold.json",JSON.stringify({id:newHold.hold.id,draft:winner.draftId}));
    await page.reload();
    await page.getByRole("heading",{name:"Meet your recommended tutor"}).waitFor();
    console.log("WAIT TC31 expire only synthetic hold listed in /tmp/tc31-hold.json");
    for(let i=0;i<120&&!fs.existsSync("/tmp/tc31-expired");i++)await new Promise(r=>setTimeout(r,1000));
    assert.ok(fs.existsSync("/tmp/tc31-expired"),"expiry fixture not applied");
    await page.reload();
    await page.getByText(/This slot is no longer reserved/).waitFor();
    assert.equal(await page.getByRole("heading",{name:"Meet your recommended tutor"}).count(),0);
    await page.getByRole("heading",{name:"Choose a date and time"}).waitFor();
    assert.equal((await winner.schedule("state")).addressId,winner.state.addressId);
    console.log("PASS TC31 expired reservation returns to scheduling with address retained");
  }finally{
    for(const c of clients){const s=await c.schedule("state");if(s.hold)await c.schedule("release",{holdId:s.hold.id});}
    await browser.close();
  }
})().catch(e=>{console.error(e.message.split("Call log:")[0].replace(/https:\/\/\S+/g,"[URL]"));process.exitCode=1;});
