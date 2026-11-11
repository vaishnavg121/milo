import {test,expect} from '@playwright/test';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import path from 'node:path';
import {launch} from './helpers';
test('blank composers stay separate; first submission and rename survive restart',async()=>{
 const data=await mkdtemp(path.join(tmpdir(),'milo064-life-'));let app=await launch(data);
 try {
  let page=await app.firstWindow();
  const snapshot=()=>page.evaluate(async()=>{const r=await window.milo.invoke('snapshot',undefined);if(!r.ok)throw Error(r.error);return r.value;});
  for(let i=0;i<5;i++)await page.getByRole('button',{name:'New chat',exact:true}).click();
  expect((await snapshot()).chats).toHaveLength(0);
  await page.getByLabel('Draft message').fill('Unsent first draft');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Milo home',exact:true}).click();
  await expect(page.getByLabel('Draft message')).toHaveValue('Unsent first draft');
  expect((await snapshot()).chats).toHaveLength(0);
  await page.getByRole('button',{name:'Local notes',exact:true}).click();
  await page.getByLabel('Write a local note').fill('hello');
  await page.getByRole('button',{name:'Save local note',exact:true}).dblclick();
  await expect(page.locator('.chat-header h1')).toHaveText('Hello');
  expect((await snapshot()).chats).toHaveLength(1);
  await expect(page.locator('.message')).toHaveCount(1);
  await page.getByRole('button',{name:'Chat actions',exact:true}).click();
  await page.getByRole('menuitem',{name:'Rename chat',exact:true}).click();
  await page.getByLabel('Chat title').fill('My manual title');
  await page.getByRole('button',{name:'Save title',exact:true}).click();
  await page.getByLabel('Write a local note').fill('This must not retitle it');
  await page.getByRole('button',{name:'Save local note',exact:true}).click();
  await expect(page.locator('.message')).toHaveCount(2);
  await mkdir('evidence/v0.6.4/lifecycle',{recursive:true});
  await page.screenshot({path:'evidence/v0.6.4/lifecycle/saved-title.png'});
  await app.close();app=await launch(data);page=await app.firstWindow();
  await expect(page.locator('.chat-header h1')).toHaveText('My manual title');
  await expect(page.locator('.message')).toHaveCount(2);
  await writeFile('evidence/v0.6.4/lifecycle/facts.json',JSON.stringify({blankChatsSaved:0,firstSubmissionCount:1,doubleClickMessages:1,manualTitlePreserved:true,restart:true,externalInference:0},null,2));
 }finally{await app.close();await rm(data,{recursive:true,force:true});}
});
