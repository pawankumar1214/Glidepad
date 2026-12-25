#pragma once
#import "Platform.h"
typedef struct {int count,identifier; double x,y,ms;} Touch;
typedef void (*FrameHandler)(Touch);
BOOL startPad(FrameHandler deliver);
void stopPad(void);
BOOL keyHeld(NSArray *trigger);
void sendKey(unsigned short code,uint64_t flags);
void sendText(NSString *s);
void sendMedia(int code);
void sendScroll(int steps);
double setLevel(NSString *name,int steps,NSString **error);
BOOL tileFrontWindow(NSString *mode);
void stopAwake(void);
BOOL beginAwake(void);
