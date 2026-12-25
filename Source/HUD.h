#pragma once
#import "Platform.h"
@interface PadView:NSView
@property(strong) NSDictionary *map,*settings;
@property(copy) NSString *title;
@property(strong) id zone;
@property(strong) NSMutableArray *trail;
@property double level;
@property BOOL compact;
-(void)resetWith:(NSDictionary*)map settings:(NSDictionary*)config;
-(void)track:(NSDictionary*)event;
@end
@interface Overlay:NSObject
@property(strong) NSPanel *panel;
@property(strong) PadView *drawing;
-(void)show:(NSDictionary*)map settings:(NSDictionary*)config;
-(void)hide;
@end
