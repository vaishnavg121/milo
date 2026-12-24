import { BrowserWindow, WebContentsView, session, Menu } from 'electron';
import { randomUUID } from 'node:crypto';
import { applicationURL, restorableBrowserURL, browserAddress } from './urlRouting';
import type { PreviewState, PreviewOperations } from '../shared/browser';
type SavedTab = { id: string; url: string; title: string; zoom: number; closed?: boolean };
type Tab = { view: WebContentsView; error: string; /** The page needs a real browser, for a Google sign-in or for a window of its own. */ blocked: boolean; /** The Google address it wanted. */ signIn: string; /** The page that asked for this tab as a pop-up. */ from: string; /** An address that has not shown a page yet. */ asked: string; attached: boolean; popupURL: string | null; httpOrigins: Set<string>; favicon: string | null; faviconFor: string };
type Options = {
  open?: (url: string, id?: string) => Promise<boolean>;
  openTab?: (url: string) => Promise<boolean>;
  read?: () => SavedTab[];
  save?: (tabs: SavedTab[]) => void;
  restore?: () => boolean;
  initialZoom?: () => number;
  /** Chrome is installed and can open a window of its own for Milo. */
  chrome?: () => boolean;
  /** What a new tab opens; nothing when empty. */
  home?: () => string;
};
const GOOGLE_SIGN_IN = 'Google does not allow signing in inside apps like Milo, only in a real browser.';
const OWN_WINDOW = 'This page wants a window of its own, often for a sign-in. That works only in a real browser.';
const googlePage = (url: string) => /^https:\/\/([\w-]+\.)*(google\.com|youtube\.com)\//i.test(url);
/** A site's own address for "Continue with Google", such as /start_google_sso. */
const googlePopup = (url: string) => { const { pathname } = new URL(url); return /google/i.test(pathname) && /sso|auth|log-?in|sign-?in|popup|connect/i.test(pathname); };
export class BrowserPreview {
  private tabs = new Map<string, Tab>();
  private stored: SavedTab[] | null = null;
  private isolated: Electron.Session | null = null;
  /** The pop-up being opened as a tab, and the page that asked for it. */
  private popup: { url: string; from: string } | null = null;
  constructor(private host: () => BrowserWindow | null, private options: Options = {}) {}
  private records() { return this.stored ||= (this.options.read?.() || []).slice(0,24); }
  private remember(id: string, closed = false) {
    const tab = this.tabs.get(id), wc = tab?.view.webContents;
    if (!wc || wc.isDestroyed()) return;
    const url = restorableBrowserURL(wc.getURL());
    const rest = this.records().filter(t => t.id !== id);
    this.stored = url ? [...rest, {id,url,title:wc.getTitle().slice(0,100),zoom:wc.getZoomFactor(),closed}].slice(-24) : rest;
    try { this.options.save?.(this.stored); } catch { tab!.error='This browser address could not be saved. Reloading the page is still available.'; }
  }
  /**
   * The browser's own profile, separate from Milo's: cookies and site storage stay after a restart, so
   * sign-ins last until they are cleared. (The installed app encrypts cookies: see electron-builder.yml.)
   */
  private profile() {
    if (this.isolated) return this.isolated;
    const isolated = session.fromPartition('persist:milo-browser');
    isolated.setPermissionRequestHandler((_wc,_p,callback)=>callback(false));
    isolated.setPermissionCheckHandler(()=>false);
    isolated.setDevicePermissionHandler(()=>false);
    isolated.setDisplayMediaRequestHandler((_request,callback)=>callback({}));
    isolated.on('will-download', event=>event.preventDefault());
    // Backstop for pages the navigation events below do not see. What a page loads for itself is its own business.
    isolated.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{
      if(details.resourceType!=='mainFrame')return callback({});
      let blocked=true;
      try {blocked=applicationURL(details.url,true).kind==='authentication';}catch{}
      if(blocked){const tab=[...this.tabs.values()].find(t=>t.view.webContents.id===details.webContentsId);if(tab)this.blockSignIn(tab,details.url);}
      callback({cancel:blocked});
    });
    return (this.isolated = isolated);
  }
  /** Writes cookies and site storage to disk: Milo ends at once when it closes. */
  async flush() {
    if(!this.isolated)return;
    this.isolated.flushStorageData();
    await this.isolated.cookies.flushStore();
  }
  /** Signs out of every site and forgets what they stored. Open pages load again, signed out. */
  async clearData() {
    const profile=this.profile();
    await Promise.all([profile.clearStorageData(),profile.clearCache(),profile.clearAuthCache()]);
    await profile.cookies.flushStore();
    for(const {view} of this.tabs.values())if(view.webContents.getURL())view.webContents.reload();
    return true;
  }
  /** The page stays where it is, and the person chooses a real browser for it. */
  private blockSignIn(tab: Tab, url: string, message = GOOGLE_SIGN_IN) { tab.error=message;tab.blocked=true;tab.signIn=url; }
  /**
   * What a real browser opens for this tab. Another site's own page, because its "Continue with Google"
   * has to start there, and a pop-up has to answer the page that opened it. Google's pages go straight
   * to their sign-in.
   */
  outside(id: string): string {
    const tab=this.tabs.get(id),page=tab?.view.webContents.getURL()||'';
    if(!tab?.signIn)return page||tab?.asked||'';
    if(tab.from)return tab.from;
    if(tab.asked)return tab.asked;
    return !page||googlePage(page)?tab.signIn:page;
  }
  /** Where this tab's page is on the screen. */
  area(id: string) {
    const host=this.host(),tab=this.tabs.get(id);if(!host||!tab)return null;
    const window=host.getContentBounds(),page=tab.view.getBounds();
    return {x:window.x+page.x,y:window.y+page.y,width:page.width,height:page.height};
  }
  private ensure(id: string, home = true) {
    const existing = this.tabs.get(id);
    if (existing && !existing.view.webContents.isDestroyed()) return existing;
    if(existing)this.tabs.delete(id);
    if (this.tabs.size >= 8) throw Error('Close a browser tab before opening another (maximum eight).');
    const view = new WebContentsView({ webPreferences: { session:this.profile(),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,allowRunningInsecureContent:false,navigateOnDragDrop:false,backgroundThrottling:true } });
    const tab: Tab = {view,error:'',blocked:false,signIn:'',from:'',asked:'',attached:false,popupURL:null,httpOrigins:new Set(),favicon:null,faviconFor:''};
    this.tabs.set(id,tab);
    const wc = view.webContents;
    wc.setZoomFactor(this.options.initialZoom?.() || 1);
    wc.setWindowOpenHandler(({url})=>{
      try { const route=applicationURL(url,true);if(route.kind==='authentication')this.blockSignIn(tab,route.url);else {tab.popupURL=route.url;if(googlePopup(route.url))this.blockSignIn(tab,'');} } catch { if(!url||url==='about:blank')this.blockSignIn(tab,'',OWN_WINDOW);else tab.error='Blocked unsupported popup.'; }
      return {action:'deny'};
    });
    const guard=(event: Electron.Event<{isMainFrame:boolean}>,url:string)=>{
      try {
        const route=applicationURL(url,true);
        if(!event.isMainFrame)return;
        if (route.kind==='authentication' || (route.kind==='insecure'&&!tab.httpOrigins.has(new URL(url).origin))) {
          event.preventDefault();
          if(route.kind==='authentication'){this.blockSignIn(tab,route.url);return;}
          tab.error = 'This HTTP page needs confirmation.';
          void this.options.open?.(route.url,id).catch(()=>{tab.error='Navigation could not be completed.';});
        }
      } catch { event.preventDefault();tab.error='Blocked unsupported browser navigation.'; }
    };
    wc.on('will-navigate',guard);wc.on('will-redirect',guard);
    wc.on('will-frame-navigate',event=>{
      if (event.isMainFrame || event.url==='about:blank') return;
      try { applicationURL(event.url,true); }
      catch { event.preventDefault(); }
    });
    wc.on('context-menu',(_event,params)=>{
      if (!params.linkURL) return;
      try { const url=applicationURL(params.linkURL,true).url;Menu.buildFromTemplate([{label:'Open link in new Milo tab',click:()=>{void this.options.openTab?.(url).catch(()=>{tab.error='The new browser tab could not be opened. Close a tab and try again.';});}}]).popup({window:this.host()||undefined}); } catch {}
    });
    wc.on('did-fail-load',(_event,code,_desc,_url,main)=>{if(main&&code!==-3&&!tab.blocked)tab.error=`Navigation failed (${code}). Check the address or server, then reload.`;});
    wc.on('render-process-gone',()=>{tab.error='Browser renderer stopped. Reload to retry.';});
    wc.on('did-navigate',()=>{tab.asked='';this.remember(id);});
    wc.on('did-navigate-in-page',()=>this.remember(id));
    wc.on('page-title-updated',()=>this.remember(id));
    wc.on('did-start-navigation',(_e,_url,inPlace,main)=>{if(main&&!inPlace){tab.error='';tab.blocked=false;tab.signIn='';tab.favicon=null;tab.faviconFor='';}});
    wc.on('page-favicon-updated',(_event,icons)=>void this.favicon(tab,icons));
    wc.on('login',(event,_details,_authInfo,callback)=>{event.preventDefault();callback();tab.error='This page requires authentication. Use Open in External Browser.';});
    wc.on('before-input-event',(event,input)=>{
      if(input.type!=='keyDown'||!(input.control||input.meta)||!['+','=','-','0'].includes(input.key))return;
      event.preventDefault();void this.action(input.key==='0'?'zoom-reset':input.key==='-'?'zoom-out':'zoom-in',undefined,id).catch(()=>{tab.error='Page zoom could not be changed.';});
    });
    view.setVisible(false);
    const saved=this.options.restore?.()!==false ? this.records().find(t=>t.id===id) : undefined;
    const safe=saved ? restorableBrowserURL(saved.url) : null;
    if(safe)wc.setZoomFactor(Math.max(.5,Math.min(2.5,saved!.zoom||1)));
    const first=safe || (home ? this.options.home?.() : '');
    if(first)void wc.loadURL(first).catch(()=>{});
    return tab;
  }
  create(home = true) { const id=`browser:${randomUUID()}`;this.ensure(id,home);return this.state(id); }
  list() { return [...this.tabs.keys()].map(id=>this.state(id)); }
  httpApproved(id: string | undefined,url:string) {return !!id&&!!this.tabs.get(id)?.httpOrigins.has(new URL(url).origin);}
  navigate(id:string,url:string) {
    const route=applicationURL(url,true);
    const tab=this.ensure(id,false);tab.error='';tab.blocked=false;tab.signIn='';tab.asked=route.url;
    tab.from=this.popup?.url===route.url?this.popup.from:'';this.popup=null;
    if(route.kind==='authentication'){this.blockSignIn(tab,route.url);return this.state(id);}
    if(route.kind==='insecure')tab.httpOrigins.add(new URL(route.url).origin);
    void tab.view.webContents.loadURL(route.url).catch(()=>{});
    return this.state(id);
  }
  /** A page icon as a data URL: http(s) or data images only, at most 64 KB, through the tab's own session. */
  private async favicon(tab: Tab, icons: string[]) {
    const url = icons.find((u) => /^(https?:|data:image\/)/i.test(u));
    if (!url || url === tab.faviconFor) return;
    tab.faviconFor = url;
    try {
      if (url.startsWith('data:')) { tab.favicon = url.length <= 90_000 ? url : null; return; }
      const response = await this.isolated!.fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'follow' });
      const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!response.ok || !/^image\/(png|x-icon|vnd\.microsoft\.icon|gif|jpeg|webp|svg\+xml)$/.test(type)) return;
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > 65_536 || tab.faviconFor !== url) return;
      // SVG is shown through <img> only, where scripts never run.
      tab.favicon = `data:${type};base64,${body.toString('base64')}`;
    } catch { /* no icon: the tab shows a generic one */ }
  }
  state(id='browser'): PreviewState {
    const tab=this.tabs.get(id),wc=tab?.view.webContents;
    const live=wc&&!wc.isDestroyed()?wc:null;
    return {id,url:live?.getURL()||'',title:live?.getTitle()||'',zoom:live?.getZoomFactor()||1,popupURL:tab?.popupURL||null,loading:live?.isLoading()||false,error:tab?.error||'',signInBlocked:tab?.blocked||false,chrome:this.options.chrome?.()||false,canBack:live?.navigationHistory.canGoBack()||false,canForward:live?.navigationHistory.canGoForward()||false,favicon:tab?.favicon||null};
  }
  async action(action: PreviewOperations['preview.action']['input']['action'],url?:string,id='browser') {
    if(action==='hide'){const t=this.tabs.get(id);if(t?.view.webContents.isFocused())this.host()?.webContents.focus();t?.view.setVisible(false);return this.state(id);}
    const tab=this.ensure(id,action!=='open'),wc=tab.view.webContents;
    if(action==='state')return this.state(id);
    tab.error='';tab.blocked=false;tab.signIn='';
    if(action==='open') { const target=browserAddress(url||'');if(this.options.open)await this.options.open(target,id);else this.navigate(id,target); }
    else if(action==='reload')wc.reload();
    else if(action==='stop')wc.stop();
    else if(action==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();
    else if(action==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();
    else if(action==='popup'&&tab.popupURL){const popup=tab.popupURL;tab.popupURL=null;this.popup={url:popup,from:wc.getURL()};await this.options.openTab?.(popup);}
    else if(action.startsWith('zoom-')) {const levels=[.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5],current=wc.getZoomFactor();const next=action==='zoom-reset'?1:action==='zoom-in'?(levels.find(v=>v>current+.01)||2.5):([...levels].reverse().find(v=>v<current-.01)||.5);wc.setZoomFactor(next);this.remember(id);}
    return this.state(id);
  }
  bounds(rect: PreviewOperations['preview.bounds']['input']) {
    const host=this.host(),tab=this.tabs.get(rect.id||'browser');if(!host||!tab)return false;
    if(!tab.attached){host.contentView.addChildView(tab.view);tab.attached=true;}
    const zoom=host.webContents.getZoomFactor(),[w,h]=host.getContentSize();
    const x=Math.max(0,Math.min(w,Math.round(rect.x*zoom))),y=Math.max(Math.round(48*zoom),Math.min(h,Math.round(rect.y*zoom)));
    const width=Math.max(0,Math.min(w-x,Math.round(rect.width*zoom))),height=Math.max(0,Math.min(h-y,Math.round(rect.height*zoom)));
    tab.view.setBounds({x,y,width,height});
    if(!rect.visible&&tab.view.webContents.isFocused())host.webContents.focus();
    tab.view.setVisible(rect.visible&&width>=50&&height>=40&&host.isVisible()&&!host.isMinimized());
    return true;
  }
  closeTab(id:string,closed=true) {
    const tab=this.tabs.get(id);if(!tab)return true;
    this.remember(id,closed);
    if(tab.attached&&this.host()&&!this.host()!.isDestroyed())this.host()!.contentView.removeChildView(tab.view);
    if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false});
    this.tabs.delete(id);return true;
  }
  close() {for(const id of [...this.tabs.keys()])this.closeTab(id,false);}
}
