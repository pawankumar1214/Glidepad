# Glidepad for macOS

Glidepad is a free, independent menu bar utility for Apple silicon Macs. It was designed around the public interactions shown on the [ZincWolf Trackpad product page](https://zincwolf.app/trackpad). This project uses its own code, icons and layout. It does not contain or modify ZincWolf software. There is no license check, subscription, updater or analytics service.

![Glidepad controls and trackpad layout](docs/controls.png)

## Quick start

Use an Apple silicon Mac running macOS 14 or newer with Apple's Command Line Tools. From the project folder, run the local build.

```sh
/bin/zsh ./Build.command
```

Open **Practice** to try the on-screen trackpad. For physical gestures, allow Accessibility for the copy you trust. Hold the right Command key, slide one finger up the right edge, lift your finger and release the key. See [the setup guide](START-HERE.txt) for other default bindings.

The gesture engine has automated tests. Physical input, display control and permissions still need verification on a Mac. Private macOS interfaces used for trackpad contacts can change with OS updates.

## Choosing a layout

| Use | Suggested preset | What it gives you |
| --- | --- | --- |
| Web browsing | Brave | Go back, edit the address, open a tab, reopen the last tab, switch tabs along the bottom |
| Coding | VS Code | Quick Open, Command Palette, comment, terminal and save |
| Spreadsheets | Excel | Scroll, zoom, undo/redo, copy, paste, find, filter and save |
| Desk work | Office desk | Notes, Calculator, Downloads, screen capture and a focus session |
| Calls | Zoom | Audio and video toggles, Notes and a keep-awake timer |
| Presentations | Presenting | Previous slide, next slide, Escape and display timer |
| Minimal setup | Minimal | Brightness and volume only |

**Controls → Add app** lets you choose an installed app and set a starting preset. Use the layout selector to edit a layout. Physical gestures target the app in front when you first hold the activation key. If it has no layout, Glidepad uses All apps. The selector is an editor, so selecting a layout in the settings window does not lock that layout across other apps. Release and press the key again after switching apps.

Each of the 49 starting presets is an editable set of bindings. Presets use Mac shortcuts and assume common app defaults. Localized keyboards, custom shortcuts, menu focus, a media player's keyboard controls or a different app version can change what a key does. Use Keyboard shortcut to record the keys your app expects. A player must have focus for arrow-key seeking. Media keys target the system media session.

Click a slider to reverse it. Choose Custom pair and save to edit an action for each direction. The order follows decreasing and increasing values. Change button widths in the action editor when there are two or three buttons. Adding a new button initially creates an inactive slot. Removing the last button removes its assignment.

## Practice and training

In Practice, real gestures show their result without executing it. Normal clicks and macOS gestures may still work. Opening a different tab or closing the settings window ends practice. For a permission-free simulation, drag inside the illustrated pad. Complete all five items on the practice checklist with the Everyday layout.

To train a symbol, use Shapes → Teach a shape. Use a continuous line and repeat it three times. If the starting point, size or direction varies too much, retry the sample. Glidepad normalizes each sample to 32 points and saves those points in the layout. Trained shapes take priority over built-in gestures. Avoid shapes that look alike. Click the action next to a shape to change it, or assign Off.

The focus timer counts down 25 minutes in the menu bar. A visual message appears at the end. It does not change Focus or Do Not Disturb settings. Keep awake prevents idle display sleep for up to 45 minutes. Press Stop or quit to end it early. Do not leave a private screen visible unattended. Neither timer survives quitting the app.

## Permissions and privacy

- Accessibility allows control of the pointer, synthetic shortcuts and window positioning. Grant this only to a trusted build. Settings shows the current permission, pointer control, device connection and touch status.
- The event tap receives mouse motion, left-button changes and modifier changes. It does not subscribe to ordinary key-down or key-up events. Shortcut recording uses a focused field inside the settings window.
- Once enabled, a private macOS framework supplies contact coordinates. The gesture engine handles one finger while your chosen key is held. A second finger cancels recognition until all fingers lift. The app uses a short in-memory trace and saves only deliberately trained examples. It does not keep a history of your gestures.
- Preferences, custom phrases and chosen file paths are stored locally in your user defaults. Backups contain these in readable form. Do not store passwords or sensitive text. Only import backups you trust. Actions can type text, open files or URLs, and invoke a named Apple Shortcut. These actions may cause the target app to access the internet.
- Open at login is optional and off by default. Settings → Restore defaults resets all layouts and gesture preferences. Pause and login choices are separate.
- To remove the app, turn off Open at login, quit via the menu bar, remove the Accessibility entry and move the app to Trash. For optional deletion of saved preferences after quitting, run `defaults delete local.glidepad.mac`. This deletes all Glidepad layouts and trained gestures.

## If something does not respond

| Symptom | Try this |
| --- | --- |
| No window | Click the hand icon in the menu bar and choose Open Glidepad. Check for menu icons hidden by the notch or other utilities. |
| No touch response | Open Settings and check Accessibility and pointer control. Choose Reconnect and try one finger in Practice. If the app was rebuilt or moved, remove the old Accessibility entry, add the new copy, then quit and reopen. |
| Nothing after waking | Use Reconnect. The app also tries to reconnect automatically after wake. |
| Other gestures interfere | Pause other trackpad utilities. Hold the key before touching the pad. Lift your finger before releasing the key. Narrow the edge width or pick a less-used modifier. |
| Wrong actions | Check which app has focus, its selected preset and any customized macOS keyboard shortcuts. The default Mission Control shortcut is Control–Up Arrow. |
| External monitor or audio output ignores a slider | Built-in brightness is the primary target. External displays, fixed-volume digital outputs and some audio devices do not accept these controls. |
| Keyboard light does not change | Ambient lighting and the hardware can limit keyboard brightness. If the interface is unavailable, assign tabs or zoom to the bottom edge. |
| A window cannot move | Some apps, fixed-size windows and full-screen windows reject sizing. Restore remembers the most recently tiled window until another one is tiled or Glidepad exits. |
| Trackpad stops working after an OS update | Apple can change private interfaces. Try the local build and its self-check. If an interface is missing, the engine needs a compatibility update. Keep system protections enabled. |

## Build and test

The build script uses Apple's local SDK and codesign. It creates a new bundle under `~/Applications` and checks the signature and gesture engine before opening it. It preserves existing copies. Edit `Source/Resources` and rebuild to update the app.

- `Source/Main.m` manages the menu bar, permission checks, WebKit bridge, modifier gate, timers and action execution.
- `Source/Hardware.m` connects to MultitouchSupport, Core Audio, DisplayServices, CoreBrightness, Accessibility, Quartz and the display sleep assertion. The input API is private and supports one default trackpad at a time. Simultaneous use of two trackpads has not been implemented.
- `Source/HUD.m` draws the non-activating on-screen guide.
- `Source/Resources/core.js` contains shared recognition, layouts, configuration validation and action mappings. It runs in JavaScriptCore for hardware input and in the settings web view for practice.
- `Source/Resources/index.html`, `app.js`, `icons.js`, `style.css` and `mark.svg` supply the offline editor. The settings view only accepts messages from its own local main document.
- Run `node Tests/gestures.cjs` from this folder with Node 18 or newer to run 16 groups of deterministic gesture and configuration tests. Node is unnecessary for normal use.
- Run `/Applications/Glidepad.app/Contents/MacOS/Glidepad --self-test` if the app is installed in Applications. The test checks JavaScriptCore, preset validity, a tap, an edge slide and required touch symbols. It cannot confirm hardware behavior. Try the physical gestures in Practice before assigning important shortcuts.

## Apple references

[Accessibility permissions](https://support.apple.com/guide/mac-help/mh43185/mac) · [Opening apps safely](https://support.apple.com/en-us/102445) · [Installing Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools/)

