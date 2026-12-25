#import "Hardware.h"
#import "HUD.h"
#include <string.h>

static NSString *const configKey=@"Glidepad.preferences.v1";
static NSString *fileText(NSString *name){
 NSString *path=[[[NSBundle mainBundle]resourcePath]stringByAppendingPathComponent:name];
 return [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:NULL];
}
static NSString *asJSON(id value){
 NSData *data=[NSJSONSerialization dataWithJSONObject:value options:0 error:NULL];
 return data?[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding]:@"{}";
}
static NSDictionary *parseJSON(NSString *s){
 if(!s.length)return nil;
 id data=[NSJSONSerialization JSONObjectWithData:[s dataUsingEncoding:NSUTF8StringEncoding] options:0 error:NULL];
 return [data isKindOfClass:NSDictionary.class]?data:nil;
}
@interface Glidepad:NSObject<NSApplicationDelegate,NSWindowDelegate,WKScriptMessageHandler>
@property(strong) NSStatusItem *status;
@property(strong) NSMenuItem *pauseItem,*timerItem,*awakeItem;
@property(strong) NSWindow *window;
@property(strong) WKWebView *web;
@property(strong) Overlay *hud;
@property(strong) JSContext *js;
@property(strong) NSDictionary *config,*map;
@property(strong) NSString *json,*practiceBundle,*lastState;
@property(strong) NSURL *resources;
@property BOOL paused,ready,connected,allowed,held,tracking,practice,training,blocked,pressed,seen,stale;
@property double swallowUntil,stillUntil,hapticAt,focusUntil,awakeUntil,lastFrame;
@property CFMachPortRef tap;
@property CFRunLoopSourceRef tapSource;
-(void)received:(Touch)t;
-(void)syncHold;
-(void)stopHold;
-(void)updateState;
@end
static Glidepad *owner;
static void didTouch(Touch t){[owner received:t];}
static CGEventRef events(CGEventTapProxy proxy,CGEventType type,CGEventRef event,void *data){
 (void)proxy;(void)data;
 Glidepad *g=owner;
 if(type==kCGEventTapDisabledByTimeout||type==kCGEventTapDisabledByUserInput){
  [g stopHold];if(g.tap)CGEventTapEnable(g.tap,true);return event;
 }
 if(type==kCGEventFlagsChanged){
  // A flags change only schedules a state check. The keyboard event is untouched.
  dispatch_async(dispatch_get_main_queue(),^{[g syncHold];});return event;
 }
 if(type==kCGEventLeftMouseUp&&g.pressed){g.pressed=NO;return NULL;}
 if(g.paused||!g.connected||!g.allowed)return event;
 double now=seconds();
 if(type==kCGEventMouseMoved&&g.held&&(g.tracking||now<g.stillUntil)&&now-g.lastFrame<.35)return NULL;
 if(type==kCGEventLeftMouseDown&&(g.swallowUntil>now||(g.blocked&&now-g.lastFrame<.35))){
  g.pressed=YES;return NULL;
 }
 return event;
}
@implementation Glidepad
-(void)post:(NSString*)kind data:(id)value{
 if(!self.ready||!self.web)return;
 NSString *script=fmt(@"window.fromGlidepad(%@)",asJSON(@{@"kind":kind,@"value":value?:[NSDictionary dictionary]}));
 [self.web evaluateJavaScript:script completionHandler:nil];
}
-(void)notice:(NSString*)s{[self post:@"notice" data:s];}
-(void)loadConfig:(NSString*)s{
 [self stopHold];
 NSString *json=[[self.js[@"configure"]callWithArguments:@[s?:@""]]toString];
 NSDictionary *c=parseJSON(json);if(!c)return;
 self.config=c;self.json=json;
}
-(void)buildMenu{
 self.status=[[NSStatusBar systemStatusBar]statusItemWithLength:NSVariableStatusItemLength];
 NSImage *icon=[NSImage imageWithSystemSymbolName:@"rectangle.and.hand.point.up.left" accessibilityDescription:@"Glidepad"];
 if(!icon)icon=[NSImage imageWithSystemSymbolName:@"hand.draw" accessibilityDescription:@"Glidepad"];
 if(icon){icon.template=YES;self.status.button.image=icon;}else self.status.button.title=@"GP";
 self.status.button.toolTip=@"Glidepad";
 NSMenu *menu=[[NSMenu alloc]initWithTitle:@"Glidepad"];
 NSArray *names=@[@"Open Glidepad…",@"Practice gestures…",@"Pause gestures",@"",@"Start focus timer",@"Keep display awake",@"",@"Reconnect trackpad",@"Quit Glidepad"];
 SEL actions[]={@selector(show:),@selector(practise:),@selector(pause:),NULL,@selector(focus:),@selector(awake:),NULL,@selector(retry:),@selector(quit:)};
 for(NSUInteger i=0;i<names.count;i++){
  if(!actions[i]){[menu addItem:NSMenuItem.separatorItem];continue;}
  NSMenuItem *item=[[NSMenuItem alloc]initWithTitle:names[i] action:actions[i] keyEquivalent:i==8?@"q":i==0?@",":@""];
  item.target=self;[menu addItem:item];
  if(i==2)self.pauseItem=item;if(i==4)self.timerItem=item;if(i==5)self.awakeItem=item;
 }
 self.status.menu=menu;
 // A standard Edit menu lets the web editor handle Command-C / V / Z.
 NSMenu *bar=[NSMenu new], *edit=[[NSMenu alloc]initWithTitle:@"Edit"];
 NSMenuItem *e=[[NSMenuItem alloc]initWithTitle:@"Edit" action:NULL keyEquivalent:@""];
 [bar addItem:e];e.submenu=edit;
 [edit addItemWithTitle:@"Undo" action:@selector(undo:) keyEquivalent:@"z"];
 [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
 [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
 [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
 [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
 [NSApplication sharedApplication].mainMenu=bar;
}
-(void)show:(id)sender{
 (void)sender;
 if(!self.window){
  NSRect frame=rect(0,0,1000,722);
  NSWindow *w=[[NSWindow alloc]initWithContentRect:frame styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];
  w.title=@"Glidepad";w.releasedWhenClosed=NO;w.delegate=self;w.contentMinSize=(NSSize){780,560};
  w.backgroundColor=[NSColor colorWithSRGBRed:.067 green:.078 blue:.106 alpha:1];
  w.appearance=[NSAppearance appearanceNamed:@"NSAppearanceNameDarkAqua"];
  WKWebViewConfiguration *conf=[WKWebViewConfiguration new];conf.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
  [conf.userContentController addScriptMessageHandler:self name:@"glide"];
  self.web=[[WKWebView alloc]initWithFrame:frame configuration:conf];w.contentView=self.web;
  self.resources=[NSBundle mainBundle].resourceURL;
  [self.web loadFileURL:[self.resources URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:self.resources];
  [w center];self.window=w;
 }
 [[NSApplication sharedApplication]activateIgnoringOtherApps:YES];[self.window makeKeyAndOrderFront:nil];[self updateState];
}
-(void)windowWillClose:(NSNotification*)n{(void)n;[self stopHold];self.practice=NO;self.training=NO;[self post:@"closed" data:[NSDictionary dictionary]];}
-(BOOL)applicationShouldHandleReopen:(NSApplication*)app hasVisibleWindows:(BOOL)visible{
 (void)app;(void)visible;[self show:nil];return YES;
}
-(void)practise:(id)sender{[self show:sender];[self post:@"practice" data:[NSDictionary dictionary]];}
-(void)quit:(id)sender{[[NSApplication sharedApplication]terminate:sender];}
-(void)pause:(id)sender{
 (void)sender;self.paused=!self.paused;[self stopHold];
 [NSUserDefaults.standardUserDefaults setBool:self.paused forKey:@"paused"];
 self.pauseItem.title=self.paused?@"Resume gestures":@"Pause gestures";
 if(self.paused){stopPad();self.connected=NO;}else [self retry:nil];[self updateState];
}
-(void)focus:(id)sender{(void)sender;self.focusUntil=self.focusUntil?0:wallSeconds()+1500;[self clock:nil];}
-(void)awake:(id)sender{
 (void)sender;
 if(self.awakeUntil){stopAwake();self.awakeUntil=0;}
 else if(beginAwake())self.awakeUntil=wallSeconds()+2700;
 else [self notice:@"macOS could not start the display timer."];
 [self clock:nil];
}
-(void)clock:(id)sender{
 (void)sender;double now=wallSeconds();
 if(self.focusUntil&&self.focusUntil<=now){
  self.focusUntil=0;[self notice:@"Focus session finished. Time for a break."];
  if(!self.held){
   [self.hud show:@{@"name":@"25 min complete · Take a break"} settings:@{@"hud":@"mini",@"theme":self.config[@"theme"]?:@"mint"}];
   dispatch_after(dispatch_time(DISPATCH_TIME_NOW,4*NSEC_PER_SEC),dispatch_get_main_queue(),^{if(!self.held)[self.hud hide];});
  }
 }
 if(self.awakeUntil&&self.awakeUntil<=now){stopAwake();self.awakeUntil=0;}
 int remain=(int)fmax(0,self.focusUntil-now),awake=(int)fmax(0,self.awakeUntil-now);
 NSString *time=fmt(@"%d:%02d",remain/60,remain%60);
 self.status.button.title=remain?fmt(@" %@",time):self.paused?@" Ⅱ":self.status.button.image?@"":@"GP";
 self.timerItem.title=remain?fmt(@"Stop focus · %@",time):@"Start focus · 25 min";
 self.awakeItem.title=awake?fmt(@"Allow sleep · %d min left",(awake+59)/60):@"Keep display awake · 45 min";
 if(self.held)[self syncHold];
 if(!self.paused){
  BOOL trust=AXIsProcessTrusted();
  if(trust!=self.allowed){[self retry:nil];return;}
 }
 [self updateState];
}
-(void)updateState{
 if(!self.ready||!self.window.isVisible)return;
 NSString *bundle=NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier?:@"";
 NSDictionary *d=@{@"access":@(self.allowed),@"device":@(self.connected),@"tap":@(self.tap!=NULL),@"paused":@(self.paused),
   @"held":@(self.held),@"seen":@(self.seen),@"focus":@(self.focusUntil),@"awake":@(self.awakeUntil),
   @"login":@(SMAppService.mainAppService.status==SMAppServiceStatusEnabled),@"app":bundle};
 NSString *s=asJSON(d);
 if(!eq(s,self.lastState)){self.lastState=s;[self post:@"state" data:d];}
}
-(void)releaseTap{
 if(self.tapSource){CFRunLoopRemoveSource(CFRunLoopGetMain(),self.tapSource,kCFRunLoopCommonModes);CFRelease(self.tapSource);self.tapSource=NULL;}
 if(self.tap){CFMachPortInvalidate(self.tap);CFRelease(self.tap);self.tap=NULL;}
 self.pressed=NO;
}
-(void)retry:(id)sender{
 (void)sender;[self stopHold];[self releaseTap];stopPad();self.connected=NO;self.seen=NO;
 self.allowed=AXIsProcessTrusted();
 if(self.allowed&&!self.paused){
  CGEventMask mask=(1ull<<kCGEventMouseMoved)|(1ull<<kCGEventFlagsChanged)|(1ull<<kCGEventLeftMouseDown)|(1ull<<kCGEventLeftMouseUp);
  self.tap=CGEventTapCreate(kCGSessionEventTap,kCGHeadInsertEventTap,kCGEventTapOptionDefault,mask,events,NULL);
  if(self.tap){
   self.tapSource=CFMachPortCreateRunLoopSource(NULL,self.tap,0);
   if(self.tapSource){CFRunLoopAddSource(CFRunLoopGetMain(),self.tapSource,kCFRunLoopCommonModes);CGEventTapEnable(self.tap,true);}
   else [self releaseTap];
  }
  if(self.tap)self.connected=startPad(didTouch);
 }
 [self updateState];
}
-(void)stopHold{
 self.held=NO;self.tracking=NO;self.blocked=NO;self.stale=NO;self.stillUntil=0;self.swallowUntil=0;
 [self.hud hide];
}
-(void)syncHold{
 BOOL down=self.allowed&&self.connected&&!self.paused&&self.tap&&keyHeld(self.config[@"trigger"]);
 if(self.held==down)return;
 if(down){
  self.held=YES;
  NSString *bundle=self.practice?self.practiceBundle:NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier;
  self.map=[[self.js[@"arm"]callWithArguments:@[bundle?:@""]]toDictionary];
  [self.hud show:self.map settings:self.config];
  if(self.practice)self.hud.drawing.title=@"Practice · Actions are off";
 }else [self stopHold];
 [self updateState];
}
-(NSString*)perform:(NSDictionary*)a{
 NSString *op=a[@"op"],*name=a[@"name"]?:@"Action",*value=a[@"value"];
 if(!op||eq(op,@"off"))return @"Off";
 if(self.practice)return fmt(@"Practice · %@",name);
 if(eq(op,@"volume")||eq(op,@"light")||eq(op,@"keys")){
  NSString *warning=nil;double n=setLevel(op,[a[@"step"]intValue],&warning);self.hud.drawing.level=n;
  return warning?:fmt(@"%@   %d%%",name,(int)round(n*100));
 }
 if(eq(op,@"key")||eq(op,@"custom"))sendKey([a[@"code"]unsignedIntValue],[a[@"mods"]unsignedIntValue]);
 else if(eq(op,@"media"))sendMedia([a[@"code"]intValue]);
 else if(eq(op,@"scroll"))sendScroll([a[@"step"]intValue]);
 else if(eq(op,@"tile")){if(!tileFrontWindow(value))return @"Window unavailable";}
 else if(eq(op,@"text"))sendText(value);
 else if(eq(op,@"focus")){[self focus:nil];return self.focusUntil?@"25 min · Focus started":@"Focus stopped";}
 else if(eq(op,@"awake")){[self awake:nil];return self.awakeUntil?@"Display awake · 45 min":@"Display timer off";}
 else if(eq(op,@"sleep")){
  NSTask *task=[NSTask new];task.executableURL=[NSURL fileURLWithPath:@"/usr/bin/pmset"];task.arguments=@[@"displaysleepnow"];
  if(![task launchAndReturnError:NULL])return @"Sleep unavailable";
 }else{
  NSURL *url=nil;NSWorkspace *ws=NSWorkspace.sharedWorkspace;
  if(eq(op,@"app"))url=[ws URLForApplicationWithBundleIdentifier:value];
  else if(eq(op,@"folder"))url=[NSURL fileURLWithPath:[NSHomeDirectory() stringByAppendingPathComponent:value]];
  else if(eq(op,@"open")&&[value hasPrefix:@"/"])url=[NSURL fileURLWithPath:value];
  else if(eq(op,@"web")&&[value hasPrefix:@"https://"])url=[NSURL URLWithString:value];
  else if(eq(op,@"shortcut")){
   NSURLComponents *u=[NSURLComponents componentsWithString:@"shortcuts://run-shortcut"];
   u.queryItems=@[[NSURLQueryItem queryItemWithName:@"name" value:value]];url=u.URL;
  }
  if(!url||![ws openURL:url])return @"Could not open item";
 }
 return name;
}
-(void)received:(Touch)t{
 if(self.paused||!self.allowed||!self.connected)return;
 if(t.count&&!self.seen){self.seen=YES;[self updateState];}
 if(!self.held&&!t.count)return;
 [self syncHold];if(!self.held)return;
 // Old frames from a stalled main loop cannot fire actions in a new app.
 double now=seconds();if(now-t.ms/1000>.25)self.stale=YES;
 if(self.stale){if(!t.count){self.stale=NO;[self stopHold];}return;}
 self.lastFrame=now;
 BOOL learn=self.practice&&self.training;
 NSDictionary *out=[[self.js[@"touchFrame"]callWithArguments:@[@(t.x),@(t.y),@(t.count),@(t.identifier),@(t.ms),@(learn)]]toDictionary];
 if(!out)return;
 BOOL start=!self.tracking&&[out[@"consume"]boolValue];self.tracking=[out[@"consume"]boolValue];
 self.blocked=self.tracking&&[out[@"swallow"]boolValue];
 if([out[@"cancel"]boolValue]){self.swallowUntil=0;self.stillUntil=0;self.hud.drawing.title=@"Multi-touch · macOS";self.hud.drawing.needsDisplay=YES;return;}
 if(!out[@"zone"])return;
 if([out[@"end"]boolValue]){
  if([out[@"swallow"]boolValue])self.swallowUntil=now+.095;
  self.stillUntil=now+.045;
 }
 PadView *d=self.hud.drawing;
 if(start){[d.trail removeAllObjects];d.level=-1;d.title=out[@"message"]?:self.map[@"name"];}
 if(out[@"message"]&&[out[@"end"]boolValue])d.title=out[@"message"];
 NSDictionary *action=out[@"action"];
 if(action){
  d.title=[self perform:action];
  if([self.config[@"haptic"]boolValue]&&![out[@"quiet"]boolValue]&&now-self.hapticAt>.06){
   [NSHapticFeedbackManager.defaultPerformer performFeedbackPattern:NSHapticFeedbackPatternAlignment performanceTime:NSHapticFeedbackPerformanceTimeNow];
   self.hapticAt=now;
  }
 }
 [d track:out];
 if(self.practice&&self.window.isVisible)[self post:@"trace" data:out];
}
-(void)pick:(BOOL)app{
 NSOpenPanel *p=[NSOpenPanel openPanel];p.canChooseFiles=YES;p.canChooseDirectories=!app;p.allowsMultipleSelection=NO;
 p.title=app?@"Choose an application for this layout":@"Choose an app, file or folder";
 if(app)p.directoryURL=[NSURL fileURLWithPath:@"/Applications"];
 [p beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result){
  if(result!=NSModalResponseOK||!p.URL)return;
  NSString *path=p.URL.path,*name=p.URL.lastPathComponent;
  if(app){
   NSString *bundle=[NSBundle bundleWithURL:p.URL].bundleIdentifier;
   if(!bundle.length){[self notice:@"Choose a Mac app in Applications."];return;}
   [self post:@"pickedApp" data:@{@"name":[name stringByDeletingPathExtension],@"bundle":bundle}];
  }else [self post:@"picked" data:@{@"path":path,@"name":name}];
 }];
}
-(void)userContentController:(WKUserContentController*)controller didReceiveScriptMessage:(WKScriptMessage*)msg{
 (void)controller;
 if(!msg.frameInfo.isMainFrame||msg.webView!=self.web||!self.web.URL.isFileURL||
    !eq(self.web.URL.path,[self.resources URLByAppendingPathComponent:@"index.html"].path)||
    ![msg.body isKindOfClass:NSDictionary.class])return;
 NSDictionary *m=msg.body;NSString *cmd=m[@"cmd"];
 if(eq(cmd,@"ready")){
  self.ready=YES;self.lastState=nil;[self post:@"init" data:self.config];[self updateState];
 }else if(eq(cmd,@"save")){
  NSString *s=m[@"json"];
  if([s isKindOfClass:NSString.class]&&s.length<1000000&&[[self.js[@"Glide"][@"safeJSON"]callWithArguments:@[s]]toBool]){
   [self loadConfig:s];[NSUserDefaults.standardUserDefaults setObject:self.json forKey:configKey];
  }else [self notice:@"Could not save. Check your settings or layout size."];
 }else if(eq(cmd,@"practice")){
  [self stopHold];self.practice=[m[@"enabled"]boolValue];self.training=[m[@"training"]boolValue];self.practiceBundle=m[@"bundle"]?:@"";
 }else if(eq(cmd,@"access")){
  AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)@{(__bridge NSString*)kAXTrustedCheckOptionPrompt:@YES});
  [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:@"x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"]];
 }else if(eq(cmd,@"reconnect")){[self retry:nil];[self notice:self.connected?@"Trackpad reconnected.":@"Check Accessibility and resume gestures."];}
 else if(eq(cmd,@"pause"))[self pause:nil];
 else if(eq(cmd,@"focus"))[self focus:nil];
 else if(eq(cmd,@"awake"))[self awake:nil];
 else if(eq(cmd,@"pick")||eq(cmd,@"pickApp"))[self pick:eq(cmd,@"pickApp")];
 else if(eq(cmd,@"login")){
  SMAppService *app=SMAppService.mainAppService;NSError *e=nil;
  BOOL ok=[m[@"on"]boolValue]?[app registerAndReturnError:&e]:[app unregisterAndReturnError:&e];
  if(!ok)[self notice:e.localizedDescription?:@"Check Login Items in System Settings."];
  if(app.status==SMAppServiceStatusRequiresApproval)[SMAppService openSystemSettingsLoginItems];
  self.lastState=nil;[self updateState];
 }else if(eq(cmd,@"export")){
  NSSavePanel *p=[NSSavePanel savePanel];p.nameFieldStringValue=@"Glidepad-layouts.json";
  [p beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result){
   if(result==NSModalResponseOK&&![self.json writeToURL:p.URL atomically:YES encoding:NSUTF8StringEncoding error:NULL])[self notice:@"Could not save this file."];
  }];
 }
}
-(void)wake:(NSNotification*)n{
 (void)n;[self stopHold];dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC),dispatch_get_main_queue(),^{[self retry:nil];});
}
-(void)applicationDidFinishLaunching:(NSNotification*)n{
 (void)n;self.hud=[Overlay new];self.js=[JSContext new];
 self.js.exceptionHandler=^(JSContext *ctx,JSValue *e){(void)ctx;fprintf(stderr,"Glidepad engine error: %s\n",e.toString.UTF8String);};
 [self.js evaluateScript:fileText(@"core.js")?:@""];
 NSUserDefaults *prefs=NSUserDefaults.standardUserDefaults;
 [self loadConfig:[prefs stringForKey:configKey]];
 if(!self.config){
  NSAlert *a=[NSAlert new];a.messageText=@"Glidepad could not load its gesture engine.";a.informativeText=@"Please extract the entire archive again, including the Resources folder.";[a runModal];[self quit:nil];return;
 }
 [self buildMenu];self.paused=[prefs boolForKey:@"paused"];if(self.paused)self.pauseItem.title=@"Resume gestures";
 [self retry:nil];[self clock:nil];
 [NSWorkspace.sharedWorkspace.notificationCenter addObserver:self selector:@selector(wake:) name:NSWorkspaceDidWakeNotification object:nil];
 [NSTimer scheduledTimerWithTimeInterval:1 target:self selector:@selector(clock:) userInfo:nil repeats:YES];
 if(![prefs boolForKey:@"welcomed"]||!self.allowed||(!self.connected&&!self.paused)){
  [self show:nil];[prefs setBool:YES forKey:@"welcomed"];
 }
}
-(void)applicationWillTerminate:(NSNotification*)n{
 (void)n;[self stopHold];[self releaseTap];stopPad();stopAwake();
 [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:self];
}
@end
// Runs before AppKit, and never requests a permission or posts an input event.
static int selfCheck(void){
 JSContext *js=[JSContext new];NSString *s=fileText(@"core.js");
 if(!s.length){fprintf(stderr,"Gesture engine missing.\n");return 2;}
 [js evaluateScript:s];
 JSValue *test=[js evaluateScript:
  @"(function(){const c=configure('');if(!Glide.safeJSON(c))return false;"
   "for(const p of Object.keys(Glide.templates)){const t=Glide.defaults();"
   "t.profiles[0].pad=Glide.layout(p);if(!Glide.validate(t))return false;}"
   "arm('');touchFrame(.5,.05,1,3,10,false);"
   "if(touchFrame(0,0,0,3,60,false).action.code!==16)return false;"
   "arm('');touchFrame(.95,.6,1,4,90,false);"
   "return touchFrame(.95,.45,1,4,130,false).action.step>0;})()"];
 if(![test toBool]){fprintf(stderr,"JavaScriptCore gesture check failed.\n");return 3;}
 void *lib=dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport",RTLD_LAZY|RTLD_LOCAL);
 const char *names[]={"MTDeviceCreateDefault","MTRegisterContactFrameCallback","MTUnregisterContactFrameCallback","MTDeviceStart","MTDeviceStop"};
 for(unsigned i=0;i<sizeof names/sizeof names[0];i++){
  if(!lib||!dlsym(lib,names[i])){fprintf(stderr,"Trackpad interface unavailable: %s\n",names[i]);return 4;}
 }
 puts("Glidepad checks passed. Test gestures in Practice to verify the physical trackpad.");
 return 0;
}
int main(int argc,const char **argv){
 @autoreleasepool{
  if(argc==2&&strcmp(argv[1],"--self-test")==0)return selfCheck();
  NSApplication *a=NSApplication.sharedApplication;[a setActivationPolicy:NSApplicationActivationPolicyAccessory];
  owner=[Glidepad new];a.delegate=owner;[a run];
 }
 return 0;
}
