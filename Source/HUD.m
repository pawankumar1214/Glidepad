#import "HUD.h"

static NSColor *rgb(unsigned hex,double alpha){
 return [NSColor colorWithSRGBRed:((hex>>16)&255)/255. green:((hex>>8)&255)/255. blue:(hex&255)/255. alpha:alpha];
}
static void box(double x,double y,double w,double h,double r,NSColor *c){
 [c setFill];[[NSBezierPath bezierPathWithRoundedRect:rect(x,y,w,h) xRadius:r yRadius:r]fill];
}
static void label(NSString *s,double x,double y,double w,double size,NSColor *c){
 if(!s.length)return;
 NSDictionary *a=@{NSFontAttributeName:[NSFont systemFontOfSize:size weight:0.23],NSForegroundColorAttributeName:c};
 NSString *text=s;
 while([text sizeWithAttributes:a].width>w-6&&text.length>1)text=[text substringToIndex:text.length-1];
 if(text.length!=s.length)text=[text stringByAppendingString:@"…"];
 NSSize b=[text sizeWithAttributes:a];[text drawAtPoint:pt(x+(w-b.width)/2,y-b.height/2) withAttributes:a];
}
@implementation PadView
-(BOOL)isFlipped{return YES;}
-(void)resetWith:(NSDictionary*)map settings:(NSDictionary*)config{
 self.map=map;self.settings=config;self.level=-1;self.zone=nil;
 self.trail=[NSMutableArray array];self.title=map[@"name"]?:@"Glidepad";
 self.compact=eq(config[@"hud"],@"mini");self.needsDisplay=YES;
}
-(void)track:(NSDictionary*)e{
 if(e[@"zone"])self.zone=e[@"zone"];
 if(e[@"point"]){
  [self.trail addObject:e[@"point"]];
  if(self.trail.count>200)[self.trail removeObjectAtIndex:0];
 }
 self.needsDisplay=YES;
}
-(void)drawRect:(NSRect)dirty{
 (void)dirty;
 double w=self.bounds.size.width,h=self.bounds.size.height;
 NSString *theme=self.settings[@"theme"];unsigned accent=eq(theme,@"peach")?0xffb37d:eq(theme,@"violet")?0xc1abff:0x74edc3;
 NSColor *ink=rgb(0xeaf0fd,1),*muted=rgb(0xb1bbcd,1),*a=rgb(accent,1),*dark=rgb(0x0f141e,1),*cell=rgb(0x313949,.85);
 box(0,0,w,h,18,rgb(0x10151f,.965));box(15,18,7,7,3.5,a);
 label(self.title,24,21,w-48,13,ink);
 if(self.level>=0){
  box(18,39,w-36,4,2,cell);if(self.level>0)box(18,39,fmax(4,(w-36)*self.level),4,2,a);
 }
 double left=12,top=51,W=w-24,H=h-top-12;
 if(self.compact){
  if(![self.zone isEqual:@"draw"]||self.trail.count<2)return;
  top=31;H=20;
 }else{
  double edge=W*[self.settings[@"width"] doubleValue],center=W-2*edge;
  box(left,top,W,H,12,rgb(0x1f2633,1));
  NSArray *names=self.map[@"buttons"], *widths=self.map[@"widths"];
  double start=left+edge;
  for(NSUInteger i=0;i<names.count;i++){
   double b=center*[widths[i] doubleValue];BOOL hot=[self.zone isEqual:@(i)];
   box(start+2,top,b-4,H*.205,7,hot?a:cell);
   label(names[i],start+1,top+H*.1025,b-2,names.count>4?10:11,hot?dark:ink);start+=b;
  }
  for(int k=0;k<2;k++){
   NSString *key=k?@"right":@"left",*name=self.map[key];
   if(eq(name,@"Off"))continue;
   BOOL hot=[self.zone isEqual:key];double x=left+(k?W-edge:0);
   box(x,top,edge,H,8,hot?a:cell);
   label(@"↑",x,top+18,edge,16,hot?dark:ink);label(@"↓",x,top+H-18,edge,16,hot?dark:ink);
   NSString *sym=eq(name,@"Brightness")?@"☀":eq(name,@"Volume")?@"Vol":eq(name,@"Keyboard light")?@"⌨":name;
   label(sym,x,top+H*.5,edge,eq(sym,@"☀")?16:10,hot?dark:ink);
  }
  if(!eq(self.map[@"bottom"],@"Off")){
   BOOL hot=[self.zone isEqual:@"bottom"];
   box(left+edge+2,top+H*.85,center-4,H*.15,6,hot?a:cell);
   label(fmt(@"‹    %@    ›",self.map[@"bottom"]),left+edge,top+H*.925,center,11,hot?dark:ink);
  }
  if([self.map[@"drawing"] boolValue]&&self.trail.count<2)label(@"Draw here",left,top+H*.52,W,12,muted);
 }
 if(!self.trail.count)return;
 NSPoint q={0};NSBezierPath *line=[NSBezierPath bezierPath];
 for(NSUInteger i=0;i<self.trail.count;i++){
  NSArray *p=self.trail[i];q=pt(left+[p[0]doubleValue]*W,top+[p[1]doubleValue]*H);
  if(i==0)[line moveToPoint:q];else [line lineToPoint:q];
 }
 if([self.zone isEqual:@"draw"]){[a setStroke];line.lineWidth=2.6;[line stroke];}
 if(!self.compact){box(q.x-9,q.y-9,18,18,9,rgb(0xffffff,.26));box(q.x-4,q.y-4,8,8,4,ink);}
}
@end
@implementation Overlay
-(void)show:(NSDictionary*)map settings:(NSDictionary*)config{
 if(eq(config[@"hud"],@"off")){[self hide];return;}
 if(!self.panel){
  NSPanel *p=[[NSPanel alloc]initWithContentRect:rect(0,0,350,226)
    styleMask:NSWindowStyleMaskBorderless|NSWindowStyleMaskNonactivatingPanel
    backing:NSBackingStoreBuffered defer:NO];
  p.opaque=NO;p.backgroundColor=NSColor.clearColor;p.hasShadow=YES;p.ignoresMouseEvents=YES;
  p.hidesOnDeactivate=NO;p.level=25;
  p.collectionBehavior=NSWindowCollectionBehaviorCanJoinAllSpaces|NSWindowCollectionBehaviorFullScreenAuxiliary|NSWindowCollectionBehaviorIgnoresCycle;
  self.drawing=[[PadView alloc]initWithFrame:rect(0,0,350,226)];p.contentView=self.drawing;self.panel=p;
 }
 [self.drawing resetWith:map settings:config];
 NSRect r=pointerScreen().visibleFrame;NSPoint p=[NSEvent mouseLocation];
 BOOL mini=self.drawing.compact,near=[config[@"byMouse"]boolValue];
 double w=mini?246:366,h=mini?56:246;
 double x=near?p.x+22:r.origin.x+(r.size.width-w)/2;
 double y=near?p.y-22-h:r.origin.y+46;
 x=limit(x,r.origin.x+8,r.origin.x+r.size.width-w-8);
 y=limit(y,r.origin.y+8,r.origin.y+r.size.height-h-8);
 [self.panel setFrame:rect(x,y,w,h) display:YES];[self.panel orderFrontRegardless];
}
-(void)hide{[self.panel orderOut:nil];}
@end
