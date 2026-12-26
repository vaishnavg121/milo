import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applicationURL,restorableBrowserURL,browserAddress,signInWindow} from '../../src/main/urlRouting';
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
test('the address bar opens addresses and searches for anything else',()=>{
  for(const [typed,opened] of [
    ['https://example.com/a b','https://example.com/a b'],['example.com?q=1','https://example.com?q=1'],['docs.python.org','https://docs.python.org'],
    ['192.168.0.12:8080/admin','http://192.168.0.12:8080/admin'],['mypc:3000','http://mypc:3000'],['[::1]:5173','http://[::1]:5173'],
    ['how to merge a branch','https://www.google.com/search?q=how%20to%20merge%20a%20branch'],['c++ map & filter','https://www.google.com/search?q=c%2B%2B%20map%20%26%20filter'],
    ['error: cannot find module','https://www.google.com/search?q=error%3A%20cannot%20find%20module'],['electron','https://www.google.com/search?q=electron'],
    ['app.tsx','https://www.google.com/search?q=app.tsx'],['is example.com down','https://www.google.com/search?q=is%20example.com%20down'],
  ])assert.equal(browserAddress(typed),opened);
  for(const unsafe of ['javascript:alert(1)','data:text/html,hello','file:///C:/Windows/win.ini',''])assert.throws(()=>applicationURL(browserAddress(unsafe),true));
});
test('in the browser, sites can sign in, Google included',()=>{
  for(const url of ['https://accounts.google.com/v3/signin/identifier','https://github.com/login','https://login.microsoftonline.com/common/oauth2/v2.0/authorize','https://tenant.example.com/oauth/authorize?client_id=x'])assert.equal(applicationURL(url,true).kind,'ordinary');
  assert.equal(applicationURL('http://example.com/login',true).kind,'insecure');
  const long=`https://example.com/sso?state=${'x'.repeat(5000)}`;
  assert.throws(()=>applicationURL(long));assert.equal(applicationURL(long,true).kind,'ordinary');
  assert.throws(()=>applicationURL('https://user:password@example.com/',true));
});
test('a window for a sign-in is told apart from an ordinary new tab',()=>{
  for(const url of ['https://accounts.google.com/gsi/select?client_id=x','https://www.figma.com/start_google_sso','https://example.com/users/auth/google_oauth2','https://example.com/sso','https://github.com/login/oauth/authorize?client_id=x'])assert.equal(signInWindow(url),true,url);
  for(const url of ['https://example.com/authors','https://example.com/docs/blog-in-depth','https://example.com/'])assert.equal(signInWindow(url),false,url);
});
test('browser IPC accepts bounded tab operations without exposing native browser internals',()=>{
  assert.equal(schemas['preview.action'].safeParse({action:'state',id:'browser:00000000-0000-4000-a000-000000000001'}).success,true);
  assert.equal(schemas['preview.action'].safeParse({action:'open',id:'foreign',url:'https://example.com'}).success,false);
  assert.equal(schemas['preview.action'].safeParse({action:'state',webContentsId:1,script:'process.exit()'}).success,false);
});
