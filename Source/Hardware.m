#import "Hardware.h"

// MultitouchSupport supplies position and contact state only. There is no
// documented system-wide position API. Resolve at runtime and fail closed.
typedef struct {
 int frame; double timestamp; int path,phase,finger,hand;
 float x,y,vx,vy,pressure; int unused; float angle,major,minor;
 float physical[4];int flags[2];float density;
} Contact;
_Static_assert(sizeof(Contact)==96&&__builtin_offsetof(Contact,x)==32,"Touch ABI mismatch");
typedef void (*MTCallback)(void*,Contact*,size_t,double,size_t);
static void *mt,*pad;
static void (*unreg)(void*,MTCallback);
static int (*halt)(void*);
static void (*releasePad)(void*);
static FrameHandler handler;
static _Atomic unsigned generation;
static void contacts(void *device,Contact *items,size_t count,double timestamp,size_t frame){
 (void)timestamp;(void)frame;
 unsigned ticket=atomic_load(&generation);
 if(count>40||(!items&&count))return;
 Touch t={.ms=seconds()*1000};
 for(size_t i=0;i<count;i++){
  Contact c=items[i];
  if(c.phase!=3&&c.phase!=4)continue;
  t.identifier=c.path;t.count++;t.x=c.x;t.y=1.0-c.y;
 }
 dispatch_async(dispatch_get_main_queue(),^{
  if(ticket==atomic_load(&generation)&&device==pad&&handler)handler(t);
 });
}
void stopPad(void){
 atomic_fetch_add(&generation,1);handler=NULL;
 if(!pad)return;
 if(unreg)unreg(pad,contacts);
 if(halt)halt(pad);
 if(releasePad)releasePad(pad);
 pad=NULL;
}
BOOL startPad(FrameHandler deliver){
 stopPad();
 if(!mt)mt=dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport",RTLD_LAZY|RTLD_LOCAL);
 if(!mt)return NO;
 void *(*make)(void)=dlsym(mt,"MTDeviceCreateDefault");
 void (*reg)(void*,MTCallback)=dlsym(mt,"MTRegisterContactFrameCallback");
 int (*start)(void*,int)=dlsym(mt,"MTDeviceStart");
 unreg=dlsym(mt,"MTUnregisterContactFrameCallback");halt=dlsym(mt,"MTDeviceStop");
 releasePad=dlsym(mt,"MTDeviceRelease");
 if(!make||!reg||!start||!unreg||!halt)return NO;
 pad=make(); if(!pad)return NO;
 handler=deliver;reg(pad,contacts);
 int result=start(pad,0);
 bool (*running)(void*)=dlsym(mt,"MTDeviceIsRunning");
 if(result!=0&&running&&!running(pad)){stopPad();return NO;}
 return YES;
}
BOOL keyHeld(NSArray *trigger){
 // Side-specific flags are a fallback for systems that mask key-state queries.
 // Only read the selected modifier keys, never normal keyboard input.
 const uint64_t flag[64]={[54]=0x10,[55]=8,[56]=2,[60]=4,[58]=32,[61]=64,[59]=1,[62]=0x2000,[63]=0x800000};
 if(trigger.count<1||trigger.count>3)return NO;
 uint64_t flags=CGEventSourceFlagsState(kCGEventSourceStateHIDSystemState);
 for(NSUInteger i=0;i<trigger.count;i++){
  unsigned int k=[trigger[i] unsignedIntValue];
  if(k>=64||!flag[k]||(!(flags&flag[k])&&!CGEventSourceKeyState(kCGEventSourceStateHIDSystemState,(unsigned short)k)))return NO;
 }
 return YES;
}
void sendKey(unsigned short code,uint64_t flags){
 for(int up=0;up<=1;up++){
  CGEventRef ev=CGEventCreateKeyboardEvent(NULL,code,!up);
  if(!ev)continue;
  CGEventSetFlags(ev,flags);CGEventPost(kCGSessionEventTap,ev);CFRelease(ev);
 }
}
void sendText(NSString *s){
 if(!s.length||s.length>1000)return;
 unsigned short buf[1000];[s getCharacters:buf range:(NSRange){0,s.length}];
 for(NSUInteger i=0;i<s.length;){
  NSUInteger n=s.length-i;if(n>18)n=18;
  if(i+n<s.length&&buf[i+n-1]>=0xD800&&buf[i+n-1]<=0xDBFF)n--;
  for(int up=0;up<=1;up++){
   CGEventRef e=CGEventCreateKeyboardEvent(NULL,0,!up);
   if(!e)continue;
   CGEventSetFlags(e,0);CGEventKeyboardSetUnicodeString(e,n,buf+i);CGEventPost(kCGSessionEventTap,e);CFRelease(e);
  }
  i+=n;
 }
}
void sendMedia(int code){
 for(int up=0;up<=1;up++){
  int phase=up?0xB00:0xA00;
  NSEvent *e=[NSEvent otherEventWithType:NSEventTypeSystemDefined location:pt(0,0)
     modifierFlags:phase timestamp:0 windowNumber:0 context:nil subtype:8 data1:(code<<16)|phase data2:-1];
  if(e&&e.CGEvent)CGEventPost(kCGHIDEventTap,e.CGEvent);
 }
}
void sendScroll(int steps){
 CGEventRef e=CGEventCreateScrollWheelEvent(NULL,kCGScrollEventUnitPixel,1,steps*35);
 if(e){CGEventSetFlags(e,0);CGEventPost(kCGSessionEventTap,e);CFRelease(e);}
}
static double volume(int steps){
 AudioObjectPropertyAddress a={'dOut','glob',0};
 UInt32 device=0,n=sizeof(device);
 if(AudioObjectGetPropertyData(1,&a,0,NULL,&n,&device)||!device)return -1;
 a.mScope='outp';
 UInt32 props[]={'vmvc','volm'};
 for(int i=0;i<2;i++){
  a.mSelector=props[i];float v=0;n=sizeof(v);
  if(AudioObjectGetPropertyData(device,&a,0,NULL,&n,&v)||!isfinite(v))continue;
  v=limit(v+steps*.045,0,1);
  if(AudioObjectSetPropertyData(device,&a,0,NULL,n,&v))continue;
  if(steps>0&&v>0){a.mSelector='mute';UInt32 zero=0;AudioObjectSetPropertyData(device,&a,0,NULL,sizeof(zero),&zero);}
  return v;
 }
 return -1;
}
static double display(int steps){
 static void *lib;
 if(!lib)lib=dlopen("/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices",RTLD_LAZY|RTLD_LOCAL);
 if(!lib)return -1;
 int (*get)(uint32_t,float*)=dlsym(lib,"DisplayServicesGetBrightness");
 int (*set)(uint32_t,float)=dlsym(lib,"DisplayServicesSetBrightness");
 if(!get||!set)return -1;
 uint32_t ids[24],count=0;
 if(CGGetOnlineDisplayList(24,ids,&count))return -1;
 for(unsigned i=0;i<count;i++)if(CGDisplayIsBuiltin(ids[i])&&CGDisplayIsActive(ids[i])){
  float v=0;if(get(ids[i],&v)||!isfinite(v))continue;
  v=limit(v+.045*steps,.025,1);if(!set(ids[i],v))return v;
 }
 return -1;
}
static double keyboard(int steps){
 static id client;
 if(!client){
  if(!dlopen("/System/Library/PrivateFrameworks/CoreBrightness.framework/CoreBrightness",RTLD_LAZY|RTLD_LOCAL))return -1;
  Class c=objc_getClass("KeyboardBrightnessClient");if(c)client=[c new];
 }
 SEL read=sel_registerName("brightnessForKeyboard:"),write=sel_registerName("setBrightness:forKeyboard:");
 if(![client respondsToSelector:read]||![client respondsToSelector:write])return -1;
 float (*get)(id,SEL,uint64_t)=(void*)[client methodForSelector:read];
 void (*set)(id,SEL,float,uint64_t)=(void*)[client methodForSelector:write];
 float v=get(client,read,1);if(!isfinite(v)||v<0||v>1)return -1;
 v=limit(v+.065*steps,0,1);set(client,write,v,1);return v;
}
double setLevel(NSString *name,int steps,NSString **error){
 steps=(int)limit(steps,-3,3);
 double v=eq(name,@"volume")?volume(steps):eq(name,@"light")?display(steps):keyboard(steps);
 if(v<0){
  if(eq(name,@"keys")){*error=@"Keyboard light unavailable";return -1;}
  int code=eq(name,@"light")?(steps>0?2:3):(steps>0?0:1);
  for(int i=0;i<abs(steps);i++)sendMedia(code);
  *error=eq(name,@"volume")?@"Volume · media keys":@"Brightness · display keys";
 }
 return v;
}

static IOPMAssertionID wakeToken;
void stopAwake(void){if(wakeToken){IOPMAssertionRelease(wakeToken);wakeToken=0;}}
BOOL beginAwake(void){
 stopAwake();
 return IOPMAssertionCreateWithName((__bridge CFStringRef)@"PreventUserIdleDisplaySleep",255,
    (__bridge CFStringRef)@"Glidepad · 45 minute presentation", &wakeToken)==0;
}
static BOOL getAX(AXUIElementRef w,NSString *key,AXValueType type,void *out){
 CFTypeRef v=NULL;AXError err=AXUIElementCopyAttributeValue(w,(__bridge CFStringRef)key,&v);
 if(err||!v)return NO;
 BOOL ok=CFGetTypeID(v)==AXValueGetTypeID()&&AXValueGetValue((AXValueRef)v,type,out);CFRelease(v);return ok;
}
static BOOL putAX(AXUIElementRef w,NSString *key,AXValueType type,void *value){
 AXValueRef v=AXValueCreate(type,value);if(!v)return NO;
 BOOL ok=AXUIElementSetAttributeValue(w,(__bridge CFStringRef)key,v)==0;CFRelease(v);return ok;
}
BOOL tileFrontWindow(NSString *mode){
 static AXUIElementRef saved;static NSRect old;
 NSRunningApplication *front=[NSWorkspace sharedWorkspace].frontmostApplication;
 if(!front)return NO;
 AXUIElementRef app=AXUIElementCreateApplication(front.processIdentifier);if(!app)return NO;
 CFTypeRef w=NULL;AXUIElementCopyAttributeValue(app,(__bridge CFStringRef)@"AXFocusedWindow",&w);CFRelease(app);
 if(!w)return NO;
 AXUIElementRef win=(AXUIElementRef)w;
 NSRect now={0};BOOL ok=getAX(win,@"AXPosition",kAXValueCGPointType,&now.origin)&&getAX(win,@"AXSize",kAXValueCGSizeType,&now.size);
 if(!ok){CFRelease(w);return NO;}
 NSArray *screens=[NSScreen screens]; NSScreen *main=screens.firstObject;
 double height=main.frame.size.height; NSRect r=main.visibleFrame;double overlap=-1;
 for(NSUInteger i=0;i<screens.count;i++){
  NSScreen *s=screens[i];NSRect a=s.frame; a.origin.y=height-a.origin.y-a.size.height;
  double dx=fmin(a.origin.x+a.size.width,now.origin.x+now.size.width)-fmax(a.origin.x,now.origin.x);
  double dy=fmin(a.origin.y+a.size.height,now.origin.y+now.size.height)-fmax(a.origin.y,now.origin.y);
  double area=fmax(0,dx)*fmax(0,dy);if(area>overlap){r=s.visibleFrame;overlap=area;}
 }
 r.origin.y=height-r.origin.y-r.size.height;
 if(eq(mode,@"restore")){
  if(!saved||!CFEqual(saved,w)){CFRelease(w);return NO;}r=old;
 }else{
  if(!saved||!CFEqual(saved,w)){if(saved)CFRelease(saved);saved=(AXUIElementRef)CFRetain(w);old=now;}
  if(eq(mode,@"left")||eq(mode,@"right")){
   r.size.width=floor(r.size.width*.5);if(eq(mode,@"right"))r.origin.x+=r.size.width;
  }else if(eq(mode,@"center")){
   NSSize size={fmin(now.size.width,r.size.width*.85),fmin(now.size.height,r.size.height*.90)};
   r.origin.x+=floor((r.size.width-size.width)/2);r.origin.y+=floor((r.size.height-size.height)/2);r.size=size;
  }
 }
 putAX(win,@"AXSize",kAXValueCGSizeType,&r.size);
 BOOL moved=putAX(win,@"AXPosition",kAXValueCGPointType,&r.origin);
 BOOL sized=putAX(win,@"AXSize",kAXValueCGSizeType,&r.size);
 if(eq(mode,@"restore")&&moved&&sized){CFRelease(saved);saved=NULL;}
 CFRelease(w);return moved&&sized;
}
