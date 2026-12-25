#pragma once
#ifdef GLIDEPAD_CROSS
#import "Interfaces.h"
#else
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <JavaScriptCore/JavaScriptCore.h>
#import <ApplicationServices/ApplicationServices.h>
#import <CoreAudio/CoreAudio.h>
#import <IOKit/pwr_mgt/IOPMLib.h>
#import <ServiceManagement/ServiceManagement.h>
#endif
#import <dispatch/dispatch.h>
#import <objc/runtime.h>
#import <dlfcn.h>
#include <math.h>
#include <stdatomic.h>
#include <stdint.h>
#include <time.h>
#include <stdio.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stdlib.h>

static inline double seconds(void){
 struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec/1e9;
}
static inline double wallSeconds(void){return (double)time(NULL);}
static inline double limit(double x,double lo,double hi){return fmin(hi,fmax(lo,x));}
static inline NSRect rect(double x,double y,double w,double h){return (NSRect){{x,y},{w,h}};}
static inline NSPoint pt(double x,double y){return (NSPoint){x,y};}
static inline BOOL eq(NSString *a,NSString *b){return [a isEqualToString:b];}
static inline NSString *fmt(NSString *f,...) __attribute__((format(__NSString__,1,2)));
static inline NSString *fmt(NSString *f,...){
 va_list args;va_start(args,f);NSString *s=[[NSString alloc]initWithFormat:f arguments:args];va_end(args);return s;
}
static inline NSScreen *pointerScreen(void){
 NSPoint p=[NSEvent mouseLocation];NSArray *screens=[NSScreen screens];
 for(NSUInteger i=0;i<screens.count;i++){
  NSScreen *s=screens[i];NSRect r=s.frame;
  if(p.x>=r.origin.x&&p.y>=r.origin.y&&p.x<r.origin.x+r.size.width&&p.y<r.origin.y+r.size.height)return s;
 }
 return [NSScreen mainScreen];
}
