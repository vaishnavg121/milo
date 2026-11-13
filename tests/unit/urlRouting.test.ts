import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applicationURL,restorableBrowserURL,browserAddress} from '../../src/main/urlRouting';
import {schemas} from '../../src/shared/validation';
test('application links route ordinary pages internally and OAuth to a system user agent',()=>{
  assert.equal(applicationURL('https://antigravity.google/docs/cli/acp').kind,'ordinary');
  assert.equal(applicationURL('http://localhost:3000').kind,'ordinary');
  assert.equal(applicationURL('http://example.com').kind,'insecure');
  for(const url of ['https://accounts.google.com/o/oauth2/v2/auth?client_id=x','https://login.microsoftonline.com/common/oauth2/v2.0/authorize','https://github.com/login/oauth/authorize','https://tenant.example.com/oauth/authorize?client_id=x'])assert.equal(applicationURL(url).kind,'authentication');
  for(const url of ['file:///C:/Windows/win.ini','javascript:alert(1)','data:text/html,hello','https://user:password@example.com/','https://example.com/\n'])assert.throws(()=>applicationURL(url));
});
test('browser restoration never saves authentication, query credentials, fragments or unsafe pages',()=>{
  assert.equal(restorableBrowserURL('https://example.com/docs?token=SECRET#access_token=SECRET'),'https://example.com/docs');
  assert.equal(restorableBrowserURL('https://accounts.google.com/o/oauth2/auth?code=SECRET'),null);
  assert.equal(restorableBrowserURL('http://example.com/'),null);
  assert.equal(restorableBrowserURL('file:///C:/Windows/win.ini'),null);
  assert.equal(browserAddress('localhost:3000/test'),'http://localhost:3000/test');
  assert.equal(browserAddress('example.com/docs'),'https://example.com/docs');
  assert.equal(browserAddress('file:///C:/hello'),'file:///C:/hello');
});
test('browser IPC accepts bounded tab operations without exposing native browser internals',()=>{
  assert.equal(schemas['preview.action'].safeParse({action:'state',id:'browser:00000000-0000-4000-a000-000000000001'}).success,true);
  assert.equal(schemas['preview.action'].safeParse({action:'open',id:'foreign',url:'https://example.com'}).success,false);
  assert.equal(schemas['preview.action'].safeParse({action:'state',webContentsId:1,script:'process.exit()'}).success,false);
});
