import { BrowserWindow, WebContentsView, session, Menu } from 'electron';
import { randomUUID } from 'node:crypto';
import { applicationURL, restorableBrowserURL, browserAddress, signInWindow } from './urlRouting';
import type { PreviewState, PreviewOperations } from '../shared/browser';
type SavedTab = { id: string; url: string; title: string; zoom: number; closed?: boolean };
type Tab = { view: WebContentsView; /** A window the page opened, such as "Continue with Google". It covers the page until it closes. */ popup: WebContentsView | null; /** When the person last clicked or typed in the page. */ touched: number; error: string; attached: boolean; popupURL: string | null; httpOrigins: Set<string>; favicon: string | null; faviconFor: string };
type Options = {
  open?: (url: string, id?: string) => Promise<boolean>;
  openTab?: (url: string) => Promise<boolean>;
  read?: () => SavedTab[];
  save?: (tabs: SavedTab[]) => void;
  restore?: () => boolean;
  initialZoom?: () => number;
  /** What a new tab opens; nothing when empty. */
  home?: () => string;
};
const PROJECT_TAB = 'browser:project-';
export class BrowserPreview {
  private tabs = new Map<string, Tab>();
  private stored: SavedTab[] | null = null;
  private profiles = new Map<string, Electron.Session>();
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
  private profile(id = '') {
    // A page that agents wrote never runs next to the person's own sign-ins, also after a restart.
    const partition = id.startsWith(PROJECT_TAB) ? 'persist:milo-project' : 'persist:milo-browser';
    const known = this.profiles.get(partition);
    if (known) return known;
    const isolated = session.fromPartition(partition);
    isolated.setPermissionRequestHandler((_wc,_p,callback)=>callback(false));
    isolated.setPermissionCheckHandler(()=>false);
    isolated.setDevicePermissionHandler(()=>false);
    isolated.setDisplayMediaRequestHandler((_request,callback)=>callback({}));
    isolated.on('will-download', event=>event.preventDefault());
    // Backstop for pages the navigation events below do not see. What a page loads for itself is its own business.
    isolated.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{
      if(details.resourceType!=='mainFrame')return callback({});
      let blocked=true;
      try {applicationURL(details.url,true);blocked=false;}catch{}
      callback({cancel:blocked});
    });
    this.profiles.set(partition, isolated);
    return isolated;
  }
  /** Writes cookies and site storage to disk: Milo ends at once when it closes. */
  async flush() {
    for(const profile of this.profiles.values()){
      profile.flushStorageData();
      await profile.cookies.flushStore();
    }
  }
  /** Signs out of every site and forgets what they stored. Open pages load again, signed out. */
  async clearData() {
    const profile=this.profile();
    await Promise.all([profile.clearStorageData(),profile.clearCache(),profile.clearAuthCache()]);
    await profile.cookies.flushStore();
    for(const {view} of this.tabs.values())if(view.webContents.getURL())view.webContents.reload();
    return true;
  }
  /**
   * A sign-in window opens over its page in the same tab, and keeps its link to that page: the site
   * learns from it that the person signed in, and closes it.
   */
  private openPopup(id: string, tab: Tab, options: Electron.BrowserWindowConstructorOptions & { webContents?: Electron.WebContents }) {
    this.closePopup(tab);
    const popup = new WebContentsView({ webContents:options.webContents,webPreferences:options.webPreferences });
    const wc = popup.webContents;
    popup.setBackgroundColor('#ffffff');
    tab.popup=popup;
    this.listen(id,tab,wc);
    wc.setWindowOpenHandler(({url})=>{ try { tab.popupURL=applicationURL(url,true).url; } catch { tab.error='Blocked unsupported popup.'; } return {action:'deny'}; });
    wc.on('destroyed',()=>this.closePopup(tab,popup));
    popup.setBounds(tab.view.getBounds());
    if(tab.attached)this.host()?.contentView.addChildView(popup);
    popup.setVisible(tab.view.getVisible());tab.view.setVisible(false);
    if(popup.getVisible())wc.focus();
    return wc;
  }
  /** Shows the page again. Without `popup`, whichever window is open closes. */
  private closePopup(tab: Tab, popup = tab.popup) {
    if(!popup||tab.popup!==popup)return;
    const host=this.host(),wc=popup.webContents,seen=popup.getVisible();
    tab.popup=null;tab.error='';
    if(tab.attached&&host&&!host.isDestroyed())host.contentView.removeChildView(popup);
    if(wc&&!wc.isDestroyed())wc.close({waitForBeforeUnload:false});
    if(!tab.view.webContents?.isDestroyed()&&seen){tab.view.setVisible(true);tab.view.webContents.focus();}
  }
  private ensure(id: string, home = true) {
    const existing = this.tabs.get(id);
    if (existing && !existing.view.webContents.isDestroyed()) return existing;
    if(existing)this.tabs.delete(id);
    if (this.tabs.size >= 8) throw Error('Close a browser tab before opening another (maximum eight).');
    const view = new WebContentsView({ webPreferences: { session:this.profile(id),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,allowRunningInsecureContent:false,navigateOnDragDrop:false,backgroundThrottling:true } });
    const tab: Tab = {view,error:'',popup:null,touched:0,attached:false,popupURL:null,httpOrigins:new Set(),favicon:null,faviconFor:''};
    this.tabs.set(id,tab);
    const wc = view.webContents;
    wc.setZoomFactor(this.options.initialZoom?.() || 1);
    wc.on('input-event',(_event,input)=>{if(['mouseDown','mouseUp','keyDown','rawKeyDown','touchEnd','gestureTap'].includes(input.type))tab.touched=Date.now();});
    wc.setWindowOpenHandler(({url,disposition})=>{
      const asked=Date.now()-tab.touched<5000,blank=!url||url==='about:blank';
      try {
        const route=blank?null:applicationURL(url,true);
        // Only for a click or a key, as in other browsers. Everything else is offered as a tab.
        if(asked&&route?.kind!=='insecure'&&(blank||disposition==='new-window'||signInWindow(url)))return {action:'allow',createWindow:options=>this.openPopup(id,tab,options)};
        if(route)tab.popupURL=route.url;
      } catch { tab.error='Blocked unsupported popup.'; }
      return {action:'deny'};
    });
    this.listen(id,tab,wc);
    wc.on('did-navigate',()=>this.remember(id));
    wc.on('did-navigate-in-page',()=>this.remember(id));
    wc.on('page-title-updated',()=>this.remember(id));
    wc.on('page-favicon-updated',(_event,icons)=>void this.favicon(tab,icons));
    view.setVisible(false);
    // The address of a project's page is only good while Milo serves it, and its tab never shows other sites.
    if(id.startsWith(PROJECT_TAB)){if(home)tab.error='Milo no longer shows this page. Open it again from your project in Milo mode.';return tab;}
    const saved=this.options.restore?.()!==false ? this.records().find(t=>t.id===id) : undefined;
    const safe=saved ? restorableBrowserURL(saved.url) : null;
    if(safe)wc.setZoomFactor(Math.max(.5,Math.min(2.5,saved!.zoom||1)));
    const first=safe || (home ? this.options.home?.() : '');
    if(first)void wc.loadURL(first).catch(()=>{});
    return tab;
  }
  /** The rules for every page, the tab's own and the window it opens. */
  private listen(id: string, tab: Tab, wc: Electron.WebContents) {
    const guard=(event: Electron.Event<{isMainFrame:boolean}>,url:string)=>{
      try {
        if(url==='about:blank'&&tab.popup?.webContents===wc)return;
        const route=applicationURL(url,true);
        if(!event.isMainFrame)return;
        if (route.kind==='insecure'&&!tab.httpOrigins.has(new URL(url).origin)) {
          event.preventDefault();
          if(tab.popup?.webContents===wc){tab.error='This window tried to open a page without encryption, so Milo stopped it.';return;}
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
    wc.on('did-fail-load',(_event,code,_desc,_url,main)=>{if(main&&code!==-3)tab.error=`Navigation failed (${code}). Check the address or server, then reload.`;});
    wc.on('render-process-gone',()=>{tab.error='Browser renderer stopped. Reload to retry.';});
    wc.on('did-start-navigation',(_e,_url,inPlace,main)=>{if(main&&!inPlace){tab.error='';if(tab.view.webContents===wc){tab.favicon=null;tab.faviconFor='';}}});
    wc.on('login',(event,_details,_authInfo,callback)=>{event.preventDefault();callback();tab.error='This page requires authentication. Use Open in External Browser.';});
    wc.on('before-input-event',(event,input)=>{
      if(input.type!=='keyDown'||!(input.control||input.meta)||!['+','=','-','0'].includes(input.key))return;
      event.preventDefault();void this.action(input.key==='0'?'zoom-reset':input.key==='-'?'zoom-out':'zoom-in',undefined,id).catch(()=>{tab.error='Page zoom could not be changed.';});
    });
  }
  /** `project`: the tab for a page that agents built, with a session of its own. */
  create(home = true, project = false) { const id=`${project ? PROJECT_TAB : 'browser:'}${randomUUID()}`;this.ensure(id,home);return this.state(id); }
  /** Whether the person clicked or typed in this page a moment ago: then it is not loaded again under their hands. */
  inUse(id: string) { return Date.now()-(this.tabs.get(id)?.touched||0)<20_000; }
  list() { return [...this.tabs.keys()].map(id=>this.state(id)); }
  httpApproved(id: string | undefined,url:string) {return !!id&&!!this.tabs.get(id)?.httpOrigins.has(new URL(url).origin);}
  navigate(id:string,url:string) {
    const route=applicationURL(url,true);
    const tab=this.ensure(id,false);this.closePopup(tab);tab.error='';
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
      const response = await tab.view.webContents.session.fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'follow' });
      const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!response.ok || !/^image\/(png|x-icon|vnd\.microsoft\.icon|gif|jpeg|webp|svg\+xml)$/.test(type)) return;
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > 65_536 || tab.faviconFor !== url) return;
      // SVG is shown through <img> only, where scripts never run.
      tab.favicon = `data:${type};base64,${body.toString('base64')}`;
    } catch { /* no icon: the tab shows a generic one */ }
  }
  state(id='browser'): PreviewState {
    const tab=this.tabs.get(id),wc=(tab?.popup||tab?.view)?.webContents;
    const live=wc&&!wc.isDestroyed()?wc:null;
    return {id,url:live?.getURL()||'',title:live?.getTitle()||'',zoom:live?.getZoomFactor()||1,popupURL:tab?.popupURL||null,loading:live?.isLoading()||false,error:tab?.error||'',canBack:!!tab?.popup||live?.navigationHistory.canGoBack()||false,canForward:live?.navigationHistory.canGoForward()||false,favicon:tab?.favicon||null};
  }
  async action(action: PreviewOperations['preview.action']['input']['action'],url?:string,id='browser') {
    if(action==='hide'){const t=this.tabs.get(id);if((t?.popup||t?.view)?.webContents.isFocused())this.host()?.webContents.focus();t?.view.setVisible(false);t?.popup?.setVisible(false);return this.state(id);}
    const tab=this.ensure(id,action!=='open'),wc=(tab.popup||tab.view).webContents;
    if(action==='state')return this.state(id);
    tab.error='';
    if(action==='open') { const target=browserAddress(url||'');if(this.options.open)await this.options.open(target,id);else this.navigate(id,target); }
    else if(action==='reload')wc.reload();
    else if(action==='stop')wc.stop();
    else if(action==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();
    else if(action==='back')this.closePopup(tab);
    else if(action==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();
    else if(action==='popup'&&tab.popupURL){const popup=tab.popupURL;tab.popupURL=null;await this.options.openTab?.(popup);}
    else if(action.startsWith('zoom-')) {const levels=[.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5],current=wc.getZoomFactor();const next=action==='zoom-reset'?1:action==='zoom-in'?(levels.find(v=>v>current+.01)||2.5):([...levels].reverse().find(v=>v<current-.01)||.5);wc.setZoomFactor(next);this.remember(id);}
    return this.state(id);
  }
  bounds(rect: PreviewOperations['preview.bounds']['input']) {
    const host=this.host(),tab=this.tabs.get(rect.id||'browser');if(!host||!tab)return false;
    if(!tab.attached){host.contentView.addChildView(tab.view);tab.attached=true;}
    const zoom=host.webContents.getZoomFactor(),[w,h]=host.getContentSize();
    const x=Math.max(0,Math.min(w,Math.round(rect.x*zoom))),y=Math.max(Math.round(48*zoom),Math.min(h,Math.round(rect.y*zoom)));
    const width=Math.max(0,Math.min(w-x,Math.round(rect.width*zoom))),height=Math.max(0,Math.min(h-y,Math.round(rect.height*zoom)));
    tab.view.setBounds({x,y,width,height});tab.popup?.setBounds({x,y,width,height});
    const top=tab.popup||tab.view;
    if(!rect.visible&&top.webContents.isFocused())host.webContents.focus();
    top.setVisible(rect.visible&&width>=50&&height>=40&&host.isVisible()&&!host.isMinimized());
    return true;
  }
  async picture(id: string): Promise<string | null> {
    const tab = this.tabs.get(id);
    const view = tab?.popup || tab?.view;
    if (!view?.getVisible() || view.webContents.isDestroyed()) return null;
    const image = await view.webContents.capturePage().catch(() => null);
    return image && !image.isEmpty() ? `data:image/jpeg;base64,${image.toJPEG(88).toString('base64')}` : null;
  }
  closeTab(id:string,closed=true) {
    const tab=this.tabs.get(id);if(!tab)return true;
    this.remember(id,closed);this.closePopup(tab);
    if(tab.attached&&this.host()&&!this.host()!.isDestroyed())this.host()!.contentView.removeChildView(tab.view);
    if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false});
    this.tabs.delete(id);return true;
  }
  close() {for(const id of [...this.tabs.keys()])this.closeTab(id,false);}
}
