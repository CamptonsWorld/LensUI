# Desktop helper for the auto-hide E2E (tests/e2e/autohide.mjs). Reads one command per line on
# stdin and answers one JSON line per command, so the test can move the real cursor and read real
# window state without starting PowerShell for every step.
#
#   screen                      -> {"x":..,"y":..,"w":..,"h":..} (primary monitor)
#   work                        -> {"x":..,"y":..,"w":..,"h":..} (primary monitor's work area)
#   explorer restart|count      -> restarts explorer.exe (waits for its taskbar), or counts it
#   move X Y                    -> {"ok":true}
#   pos                         -> {"x":..,"y":..} (where the cursor is now)
#   click X Y                   -> left click at X,Y
#   win TITLE                   -> {"found":true,"visible":..,"transparent":..,"x":..,"y":..,"w":..,"h":..}
#   watch TITLE MS              -> samples the window every 16 ms for MS and returns
#                                  {"samples":n,"transitions":k,"states":"..."} where the state is
#                                  "T" (click-through, i.e. hidden by Lens) or "S" (shown)
#   slide X Y1 Y2 STEP DELAYMS  -> moves the cursor from (X,Y1) to (X,Y2) in STEP px steps
#   strip X Y W                 -> {"sig":"..","mean":..} what the screen really shows on the row
#                                  from (X,Y), W px wide, as DWM composed it (a picture of the
#                                  desktop, not of a page), for checks that the pixels changed
#   notepad max|normal|close    -> opens Notepad (maximised or normal) and focuses it, or closes it
#   (Lens Snip, tests/e2e/snip.mjs)
#   virtual                     -> the whole virtual desktop rect
#   fg                          -> the foreground window's visible frame {"x","y","w","h","title"}
#   drag X1 Y1 X2 Y2 STEPS MS   -> left-button drag with the real cursor
#   lasso CX CY R               -> left-button drag around a circle (freeform)
#   rclick X Y                  -> right click at X,Y
#   key VK                      -> taps a virtual key (27 Esc, 13 Enter)
#   hotkey                      -> Ctrl+Alt+X (Lens Snip's default shortcut)
#   overlays                    -> {"count":n} visible Lens Snip overlay windows (one per display)
#   game                        -> makes the window in front borderless over the primary display (a full-screen game)
#   overlayinfo                 -> {"windows":[{hwnd,tid,pid,x,y,w,h}]} the visible overlay windows, for failure reports
#   clip                        -> {"image":bool,"w":..,"h":..} image on the clipboard
#   clipclear                   -> empties the clipboard
#   shot PATH                   -> PNG of the whole virtual desktop
#   freeze MS                   -> the freeze detector: every 100 ms for MS, asks Lens's Dock and
#                                  Top Bar (Lens's main thread) and each snip overlay window to
#                                  answer WM_NULL, and times the sampler's own gaps (a starved
#                                  desktop). {"samples","mainMaxMs","overlayMaxMs","overlaySeen",
#                                  "maxGapMs","hung","slowMain"}
#   (Lens Buddy, tests/e2e/buddy.mjs)
#   res W H                     -> the largest screen mode no larger than that {"ok","code","w","h"}
#   type TEXT                   -> types the text with real keys
#   style TITLE                 -> {"found","visible","transparent","noactivate","topmost","affinity"}
#                                  (affinity 17: left out of screenshots and recordings)
#   at X Y                      -> {"title","part","x","y","w","h"} the window a click there reaches, and
#                                  which part of it: its class and where that is
#   animations [on|off]         -> {"was":bool} whether Windows' animations are on, and switches them
#   notepadtext                 -> {"text":"..","wraps":bool} what the Notepad in front holds, and whether its lines wrap
#   menu WAY                    -> {"found","shown","x","y","w","h"} where Windows has a line of Notepad's menus:
#                                  "Format", or "Format>Word Wrap" while that menu is open
#   signin open|close           -> an app of its own, "Try sign-in": a name, a password, a box to tick, and a button
#                                  that writes under it what it got, but for the password
#   parts TITLE                 -> {"all":[{"is","says","x","y","w","h"}]} the controls in a window, as they were added
#   cpu SECONDS                 -> {"lens":..,"pages":..} percent of one core used meanwhile by Lens
#                                  and by its web pages
#   jpg QUALITY PATH            -> JPEG of the whole virtual desktop
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class Desk {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  public static string Pos() { POINT p; if (!GetCursorPos(out p)) return "{\"ok\":false}"; return "{\"x\":" + p.X + ",\"y\":" + p.Y + "}"; }
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern int GetWindowLongW(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern bool SystemParametersInfoW(uint a, uint b, out RECT r, uint c);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW")] static extern bool Ask(uint a, uint b, out int on, uint c);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW")] static extern bool Tell(uint a, uint b, IntPtr on, uint c);
  /// Windows' own animations, on or off. Every open page hears it when they change.
  public static bool Animations(string to) {
    int on; Ask(0x1042, 0, out on, 0);
    if (to != null) Tell(0x1043, 0, new IntPtr(to == "on" ? 1 : 0), 2);
    return on != 0;
  }
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint which);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "GetClassNameW")] static extern int ClassOf(IntPtr h, StringBuilder s, int n);
  /// The window that a click at this spot reaches: what it is called, and which part of it that is.
  public static string At(int x, int y) {
    POINT p; p.X = x; p.Y = y;
    IntPtr h = WindowFromPoint(p), top = GetAncestor(h, 2);
    var title = new StringBuilder(200); GetWindowTextW(top, title, 200);
    var c = new StringBuilder(120); ClassOf(h, c, 120);
    RECT r; GetWindowRect(h, out r);
    return "{\"title\":\"" + title.ToString().Replace("\\", "\\\\").Replace("\"", "\\\"") + "\",\"part\":\"" + c + "\",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}";
  }
  public static string Work() { RECT r; SystemParametersInfoW(0x30, 0, out r, 0); return "{\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}"; }
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern int SetWindowLongW(IntPtr h, int i, int v);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int cx, uint f);
  /// Turns a window into a stand-in full-screen game: no caption or frame, covering the primary
  /// display, not maximised (what a borderless full-screen game looks like to Windows).
  public static void MakeFullscreen(IntPtr h) {
    int style = GetWindowLongW(h, -16);
    SetWindowLongW(h, -16, style & ~0x00C00000 & ~0x00040000); // WS_CAPTION, WS_THICKFRAME
    SetWindowPos(h, IntPtr.Zero, 0, 0, GetSystemMetrics(0), GetSystemMetrics(1), 0x0020 | 0x0040); // FRAMECHANGED, SHOWWINDOW
    SetForegroundWindow(h);
  }
  public static void Click(int x, int y) { SetCursorPos(x, y); mouse_event(2, 0, 0, 0, IntPtr.Zero); mouse_event(4, 0, 0, 0, IntPtr.Zero); }
  public static string Info(string title) {
    IntPtr h = FindWindowW(null, title);
    if (h == IntPtr.Zero) return "{\"found\":false}";
    RECT r; GetWindowRect(h, out r);
    int ex = GetWindowLongW(h, -20);
    bool t = (ex & 0x20) != 0;
    return "{\"found\":true,\"visible\":" + (IsWindowVisible(h) ? "true" : "false") + ",\"transparent\":" + (t ? "true" : "false")
      + ",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}";
  }
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, IntPtr e);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowExW(IntPtr p, IntPtr after, string c, string t);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  public static void Tap(byte vk) { keybd_event(vk, 0, 0, IntPtr.Zero); keybd_event(vk, 0, 2, IntPtr.Zero); }
  public static void Hotkey() {
    keybd_event(0x11, 0, 0, IntPtr.Zero); keybd_event(0x12, 0, 0, IntPtr.Zero);
    keybd_event(0x58, 0, 0, IntPtr.Zero); keybd_event(0x58, 0, 2, IntPtr.Zero);
    keybd_event(0x12, 0, 2, IntPtr.Zero); keybd_event(0x11, 0, 2, IntPtr.Zero);
  }
  public static void Drag(int x1, int y1, int x2, int y2, int steps, int ms) {
    SetCursorPos(x1, y1); System.Threading.Thread.Sleep(ms);
    mouse_event(2, 0, 0, 0, IntPtr.Zero);
    for (int i = 1; i <= steps; i++) { SetCursorPos(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps); System.Threading.Thread.Sleep(ms); }
    mouse_event(4, 0, 0, 0, IntPtr.Zero);
  }
  public static void Lasso(int cx, int cy, int r) {
    SetCursorPos(cx + r, cy); System.Threading.Thread.Sleep(30);
    mouse_event(2, 0, 0, 0, IntPtr.Zero);
    for (int i = 1; i <= 72; i++) { double a = i * Math.PI * 2 / 72; SetCursorPos(cx + (int)Math.Round(r * Math.Cos(a)), cy + (int)Math.Round(r * Math.Sin(a))); System.Threading.Thread.Sleep(8); }
    mouse_event(4, 0, 0, 0, IntPtr.Zero);
  }
  public static void RClick(int x, int y) { SetCursorPos(x, y); mouse_event(8, 0, 0, 0, IntPtr.Zero); mouse_event(16, 0, 0, 0, IntPtr.Zero); }
  [DllImport("user32.dll")] public static extern bool OpenClipboard(IntPtr h);
  [DllImport("user32.dll")] public static extern bool EmptyClipboard();
  [DllImport("user32.dll")] public static extern bool CloseClipboard();
  /// Empties the clipboard with no owner window. (WinForms' Clipboard.Clear makes this helper's
  /// OLE window the owner, and this thread doesn't pump messages while it waits on stdin, so the
  /// next app to empty the clipboard waits seconds for it: that measured the helper, not Lens.)
  public static bool ClipClear() {
    for (int i = 0; i < 20; i++) { if (OpenClipboard(IntPtr.Zero)) { bool ok = EmptyClipboard(); CloseClipboard(); return ok; } System.Threading.Thread.Sleep(25); }
    return false;
  }
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public static string OverlayInfo() {
    var sb = new StringBuilder("["); bool first = true;
    foreach (IntPtr h in Overlays()) { uint pid; uint tid = GetWindowThreadProcessId(h, out pid); RECT r; GetWindowRect(h, out r);
      if (!first) sb.Append(","); first = false;
      sb.Append("{\"hwnd\":" + h.ToInt64() + ",\"tid\":" + tid + ",\"pid\":" + pid + ",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}"); }
    return sb.Append("]").ToString();
  }
  public static System.Collections.Generic.List<IntPtr> Overlays() {
    var l = new System.Collections.Generic.List<IntPtr>(); IntPtr h = IntPtr.Zero;
    while ((h = FindWindowExW(IntPtr.Zero, h, "LensSnipOverlay", null)) != IntPtr.Zero) { if (IsWindowVisible(h)) l.Add(h); }
    return l;
  }
  public static string Fg() {
    IntPtr h = GetForegroundWindow(); RECT r;
    if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) GetWindowRect(h, out r);
    var sb = new StringBuilder(256); GetWindowTextW(h, sb, 256);
    return "{\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + ",\"title\":\"" + sb.ToString().Replace("\\", "/").Replace("\"", "'") + "\"}";
  }
  /// Milliseconds the window takes to answer WM_NULL, or -1 when it doesn't within 2 s.
  public static long Ask(IntPtr h) {
    var sw = System.Diagnostics.Stopwatch.StartNew(); IntPtr res;
    IntPtr ok = SendMessageTimeoutW(h, 0, IntPtr.Zero, IntPtr.Zero, 2, 2000, out res);
    return ok == IntPtr.Zero ? -1 : sw.ElapsedMilliseconds;
  }
  public static string Freeze(int ms) {
    var sw = System.Diagnostics.Stopwatch.StartNew();
    long mainMax = 0, ovMax = 0, gapMax = 0, last = 0; int n = 0, hung = 0, slow = 0; bool ovSeen = false;
    // When the overlay first showed and when its slowest answer came (ms into this sample), and how
    // many answers were over 250 ms: a failure then says "once, as it opened" or "all the way through".
    long ovFirst = -1, ovMaxAt = -1; int ovSlow = 0;
    IntPtr dock = FindWindowW(null, "Lens Dock"), bar = FindWindowW(null, "Lens Top Bar");
    while (sw.ElapsedMilliseconds < ms) {
      long t0 = sw.ElapsedMilliseconds;
      if (n > 0) gapMax = Math.Max(gapMax, t0 - last);
      last = t0; n++;
      foreach (IntPtr h in new IntPtr[] { dock, bar }) {
        if (h == IntPtr.Zero) continue;
        long a = Ask(h); if (a < 0) { hung++; a = 2000; }
        if (a > 250) slow++;
        mainMax = Math.Max(mainMax, a);
      }
      foreach (IntPtr h in Overlays()) {
        ovSeen = true; if (ovFirst < 0) ovFirst = sw.ElapsedMilliseconds;
        long at = sw.ElapsedMilliseconds; long a = Ask(h); if (a < 0) { hung++; a = 2000; }
        if (a > 250) ovSlow++;
        if (a > ovMax) { ovMax = a; ovMaxAt = at; }
      }
      long spent = sw.ElapsedMilliseconds - t0;
      if (spent < 100) System.Threading.Thread.Sleep((int)(100 - spent));
    }
    return "{\"samples\":" + n + ",\"mainMaxMs\":" + mainMax + ",\"overlayMaxMs\":" + ovMax + ",\"overlaySeen\":" + (ovSeen ? "true" : "false")
      + ",\"overlayFirstSeenMs\":" + ovFirst + ",\"overlayMaxAtMs\":" + ovMaxAt + ",\"overlaySlow\":" + ovSlow
      + ",\"maxGapMs\":" + gapMax + ",\"hung\":" + hung + ",\"slowMain\":" + slow + ",\"dock\":" + (dock != IntPtr.Zero ? "true" : "false") + "}";
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device;
    public ushort Spec, Driver, Size, Extra; public uint Fields;
    public int X, Y; public uint Orientation, FixedOutput;
    public short Color, Duplex, YRes, TTOption, Collate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Form;
    public ushort LogPixels; public uint Bits, Width, Height, Flags, Hz;
    public uint IcmMethod, IcmIntent, Media, Dither, Reserved1, Reserved2, PanWidth, PanHeight;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string dev, int n, ref DEVMODE m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsW(ref DEVMODE m, uint flags);
  public static string Res(int w, int h) {
    DEVMODE m = new DEVMODE(); m.Size = (ushort)Marshal.SizeOf(typeof(DEVMODE)); DEVMODE best = m; long area = 0;
    for (int i = 0; EnumDisplaySettingsW(null, i, ref m); i++) {
      long a = (long)m.Width * m.Height;
      if (m.Width <= w && m.Height <= h && a > area) { area = a; best = m; }
    }
    int r = area > 0 ? ChangeDisplaySettingsW(ref best, 0) : -9;
    return "{\"ok\":" + (r == 0 ? "true" : "false") + ",\"code\":" + r + ",\"w\":" + best.Width + ",\"h\":" + best.Height + "}";
  }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort Vk, Scan; public uint Flags, Time; public IntPtr Extra; }
  [StructLayout(LayoutKind.Explicit, Size = 40)] struct INPUT { [FieldOffset(0)] public uint Type; [FieldOffset(8)] public KEYBDINPUT Key; }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] a, int size);
  public static void TypeText(string s) {
    foreach (char c in s) {
      INPUT[] a = new INPUT[2];
      a[0].Type = 1; a[0].Key.Scan = c; a[0].Key.Flags = 4; // KEYEVENTF_UNICODE
      a[1] = a[0]; a[1].Key.Flags = 6;                      // and up
      SendInput(2, a, 40);
      System.Threading.Thread.Sleep(15);
    }
  }
  [DllImport("user32.dll")] static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  public static string Style(string title) {
    IntPtr h = FindWindowW(null, title);
    if (h == IntPtr.Zero) return "{\"found\":false}";
    int ex = GetWindowLongW(h, -20); uint aff; if (!GetWindowDisplayAffinity(h, out aff)) aff = 999;
    return "{\"found\":true,\"visible\":" + (IsWindowVisible(h) ? "true" : "false") + ",\"transparent\":" + ((ex & 0x20) != 0 ? "true" : "false")
      + ",\"noactivate\":" + ((ex & 0x08000000) != 0 ? "true" : "false") + ",\"topmost\":" + ((ex & 0x8) != 0 ? "true" : "false") + ",\"affinity\":" + aff + "}";
  }
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, StringBuilder l);
  /// The text box of a Notepad window: an Edit, or RichEditD2DPT in the newer Notepad.
  static IntPtr TextBox(IntPtr top) {
    IntPtr box = IntPtr.Zero;
    EnumChildWindows(top, delegate(IntPtr h, IntPtr l) {
      var c = new StringBuilder(64); GetClassNameW(h, c, 64);
      if (c.ToString() != "Edit" && c.ToString() != "RichEditD2DPT") return true;
      box = h; return false;
    }, IntPtr.Zero);
    return box;
  }
  /// Lines that wrap leave nothing to scroll sideways.
  public static bool Wraps(IntPtr top) { return (GetWindowLongW(TextBox(top), -16) & 0x100000) == 0; }
  [DllImport("user32.dll")] static extern IntPtr GetMenu(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetSubMenu(IntPtr m, int i);
  [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetMenuStringW(IntPtr m, uint i, StringBuilder s, int n, uint f);
  [DllImport("user32.dll")] static extern bool GetMenuItemRect(IntPtr h, IntPtr m, uint i, out RECT r);
  /// Where Windows has a line of Notepad's menus. Nothing of Lens is asked, so what Lens says can be held against it.
  public static string MenuLine(string way) {
    IntPtr h = FindWindowW("Notepad", null), menu = GetMenu(h);
    string[] names = way.Split('>');
    for (int k = 0; k < names.Length; k++) {
      int at = -1, n = GetMenuItemCount(menu);
      for (int i = 0; i < n && at < 0; i++) {
        var s = new StringBuilder(160); GetMenuStringW(menu, (uint)i, s, 160, 0x400);
        if (s.ToString().Replace("&", "").Split('\t')[0].TrimEnd('.') == names[k]) at = i;
      }
      if (at < 0) break;
      if (k + 1 < names.Length) { menu = GetSubMenu(menu, at); continue; }
      // A menu that has opened is a window of its own, and Windows finds that one without being told which.
      RECT r; bool shown = GetMenuItemRect(k == 0 ? h : IntPtr.Zero, menu, (uint)at, out r) && r.R > r.L;
      return "{\"found\":true,\"shown\":" + (shown ? "true" : "false") + ",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}";
    }
    return "{\"found\":false,\"shown\":false}";
  }
  /// The controls in a window: which class each is, what it says and where it is. A password box doesn't say.
  public static string Parts(string title) {
    IntPtr top = FindWindowW(null, title);
    var all = new StringBuilder("{\"all\":[");
    bool first = true;
    if (top != IntPtr.Zero) EnumChildWindows(top, delegate(IntPtr h, IntPtr l) {
      var c = new StringBuilder(64); GetClassNameW(h, c, 64);
      var t = new StringBuilder(256); SendMessageW(h, 0x0D, new IntPtr(256), t);
      RECT r; GetWindowRect(h, out r);
      if (!first) all.Append(",");
      first = false;
      all.Append("{\"is\":\"" + c.ToString().ToLowerInvariant() + "\",\"says\":\"" + t.ToString().Replace("\\", "/").Replace("\"", "'") + "\"");
      all.Append(",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + "}");
      return true;
    }, IntPtr.Zero);
    return all.Append("]}").ToString();
  }
  /// The words in a Notepad window.
  public static string TextIn(IntPtr top) {
    IntPtr box = TextBox(top);
    if (box == IntPtr.Zero) return null;
    var sb = new StringBuilder(4096); SendMessageW(box, 0x0D, new IntPtr(4096), sb);
    return sb.ToString();
  }
  public static string Watch(string title, int ms) {
    IntPtr h = FindWindowW(null, title);
    if (h == IntPtr.Zero) return "{\"found\":false}";
    var sw = System.Diagnostics.Stopwatch.StartNew();
    var sb = new StringBuilder(); int n = 0, k = 0; char last = ' ';
    while (sw.ElapsedMilliseconds < ms) {
      char c = (!IsWindowVisible(h) || (GetWindowLongW(h, -20) & 0x20) != 0) ? 'T' : 'S';
      if (last != ' ' && c != last) k++;
      last = c; sb.Append(c); n++;
      System.Threading.Thread.Sleep(16);
    }
    return "{\"found\":true,\"samples\":" + n + ",\"transitions\":" + k + ",\"states\":\"" + sb.ToString() + "\"}";
  }
}
"@
Add-Type -AssemblyName System.Drawing
function Strip([int]$x, [int]$y, [int]$w) {
  $bmp = New-Object System.Drawing.Bitmap $w, 1
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  # Plain SourceCopy, as the other captures here use: .NET refuses SourceCopy | CaptureBlt
  # ("invalid for Enum type CopyPixelOperation"), and with desktop composition a screen copy
  # already includes see-through windows such as the Dock.
  $g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size $w, 1))
  $g.Dispose()
  $sb = New-Object System.Text.StringBuilder
  $sum = 0
  for ($i = 0; $i -lt $w; $i += 4) {
    $c = $bmp.GetPixel($i, 0)
    # Coarse (16 levels per channel), so compression noise and a moving clock don't count.
    [void]$sb.Append(('{0:x}{1:x}{2:x}' -f ($c.R -shr 4), ($c.G -shr 4), ($c.B -shr 4)))
    $sum += ($c.R + $c.G + $c.B) / 3
  }
  $bmp.Dispose()
  "{`"sig`":`"$($sb.ToString())`",`"mean`":$([math]::Round($sum / [math]::Ceiling($w / 4), 1))}"
}
# A sign-in window as many apps have one. It is a program of its own, so Lens finds an app it doesn't know.
$signin = @'
using System;
using System.Drawing;
using System.Windows.Forms;
public static class TrySignIn {
  [STAThread] public static void Main() {
    Application.EnableVisualStyles();
    var f = new Form { Text = "Try sign-in", StartPosition = FormStartPosition.Manual, Location = new Point(360, 240), ClientSize = new Size(420, 240) };
    var name = new TextBox { Left = 150, Top = 30, Width = 230 };
    var word = new TextBox { Left = 150, Top = 70, Width = 230, UseSystemPasswordChar = true };
    var keep = new CheckBox { Left = 150, Top = 106, Width = 230, Text = "Keep me signed in" };
    var go = new Button { Left = 150, Top = 140, Width = 120, Height = 30, Text = "Go on" };
    var says = new Label { Left = 30, Top = 190, Width = 360, Text = "Nobody yet" };
    int n = 0;
    go.Click += delegate { n++; says.Text = "Hello " + name.Text + (keep.Checked ? ", kept, " : ", not kept, ") + n; };
    f.Controls.AddRange(new Control[] { new Label { Left = 30, Top = 33, Width = 110, Text = "User name" }, name, new Label { Left = 30, Top = 73, Width = 110, Text = "Password" }, word, keep, go, says });
    Application.Run(f);
  }
}
'@
$notepad = $null
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line.Trim().Split(" ", 3)
  try {
    switch ($a[0]) {
      "screen" { $out = "{`"x`":0,`"y`":0,`"w`":$([Desk]::GetSystemMetrics(0)),`"h`":$([Desk]::GetSystemMetrics(1))}" }
      "work" { $out = [Desk]::Work() }
      "at" { $out = [Desk]::At([int]$a[1], [int]$a[2]) }
      "animations" { $was = [Desk]::Animations($(if ($a.Count -gt 1) { $a[1] } else { $null })); $out = '{"was":' + $(if ($was) { "true" } else { "false" }) + '}' }
      "explorer" {
        $before = @(Get-Process explorer -ErrorAction SilentlyContinue).Count
        if ($a[1] -eq "restart" -and $before -gt 0) {
          Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
          Start-Sleep -Milliseconds 800
          # Windows usually restarts the shell itself; start it when it didn't.
          if (@(Get-Process explorer -ErrorAction SilentlyContinue).Count -eq 0) { Start-Process explorer.exe }
          $tray = [IntPtr]::Zero
          for ($i = 0; $i -lt 100 -and $tray -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 150; $tray = [Desk]::FindWindowW("Shell_TrayWnd", $null) }
          $out = "{`"ok`":true,`"before`":$before,`"tray`":$(if ($tray -ne [IntPtr]::Zero) { 'true' } else { 'false' })}"
        } else { $out = "{`"ok`":true,`"before`":$before}" }
      }
      "move" { [void][Desk]::SetCursorPos([int]$a[1], [int]$a[2]); $out = '{"ok":true}' }
      "pos" { $out = [Desk]::Pos() }
      "click" { [Desk]::Click([int]$a[1], [int]$a[2]); $out = '{"ok":true}' }
      "win" { $out = [Desk]::Info($line.Substring(4)) }
      "strip" { $p = $line.Split(" "); $out = Strip ([int]$p[1]) ([int]$p[2]) ([int]$p[3]) }
      "watch" {
        $i = $line.LastIndexOf(" ")
        $out = [Desk]::Watch($line.Substring(6, $i - 6), [int]$line.Substring($i + 1))
      }
      "slide" {
        $p = $line.Split(" ")
        $x = [int]$p[1]; $y1 = [int]$p[2]; $y2 = [int]$p[3]; $step = [int]$p[4]; $d = [int]$p[5]
        $dir = if ($y2 -ge $y1) { 1 } else { -1 }
        for ($y = $y1; ($dir -gt 0 -and $y -le $y2) -or ($dir -lt 0 -and $y -ge $y2); $y += $dir * $step) {
          [void][Desk]::SetCursorPos($x, $y); Start-Sleep -Milliseconds $d
        }
        $out = '{"ok":true}'
      }
      "notepad" {
        if ($a[1] -eq "close") {
          if ($notepad) { Stop-Process -Id $notepad.Id -Force -ErrorAction SilentlyContinue; $notepad = $null }
          Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
          $out = '{"ok":true}'
        } else {
          $notepad = Start-Process notepad -PassThru
          $h = [IntPtr]::Zero
          for ($i = 0; $i -lt 50 -and $h -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 100; $notepad.Refresh(); $h = $notepad.MainWindowHandle }
          if ($h -eq [IntPtr]::Zero) {
            # Windows 11 Notepad hands its window to another process: find any Notepad window.
            $g = Get-Process notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
            if ($g) { $h = $g.MainWindowHandle }
          }
          if ($h -ne [IntPtr]::Zero) {
            [void][Desk]::ShowWindow($h, $(if ($a[1] -eq "max") { 3 } else { 1 }))
            [void][Desk]::SetForegroundWindow($h)
            $out = '{"ok":true}'
          } else { $out = '{"ok":false,"error":"no notepad window"}' }
        }
      }
      "signin" {
        Get-Process TrySignIn -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        $out = '{"ok":true}'
        if ($a[1] -eq "open") {
          $exe = Join-Path ([System.IO.Path]::GetTempPath()) "TrySignIn.exe"
          if (-not (Test-Path $exe)) { Add-Type -TypeDefinition $signin -OutputAssembly $exe -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms, System.Drawing }
          Start-Process $exe
          $h = [IntPtr]::Zero
          for ($i = 0; $i -lt 100 -and $h -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 100; $h = [Desk]::FindWindowW([NullString]::Value, "Try sign-in") }
          if ($h -ne [IntPtr]::Zero) { [void][Desk]::SetForegroundWindow($h) } else { $out = '{"ok":false,"error":"no sign-in window"}' }
        }
      }
      "parts" { $out = [Desk]::Parts($line.Substring(6)) }
      "winmax" {
        # Maximises the window with this exact title and brings it to the front (Lens Browser).
        # [NullString]::Value, not $null: PowerShell turns $null into "" for a string parameter.
        $h = [Desk]::FindWindowW([NullString]::Value, $line.Substring(7))
        if ($h -ne [IntPtr]::Zero) { [void][Desk]::ShowWindow($h, 3); [void][Desk]::SetForegroundWindow($h); $out = '{"ok":true}' } else { $out = '{"ok":false,"error":"no such window"}' }
      }
      "winclose" {
        # Asks the window with this exact title to close (WM_CLOSE), like its close button.
        $h = [Desk]::FindWindowW([NullString]::Value, $line.Substring(9))
        if ($h -ne [IntPtr]::Zero) { [void][Desk]::PostMessageW($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero); $out = '{"ok":true}' } else { $out = '{"ok":false,"error":"no such window"}' }
      }
      "game" {
        # A stand-in for a full-screen game: Notepad made borderless over the primary display.
        $h = [Desk]::GetForegroundWindow()
        if ($h -ne [IntPtr]::Zero) { [Desk]::MakeFullscreen($h); Start-Sleep -Milliseconds 300; $out = '{"ok":true}' } else { $out = '{"ok":false,"error":"no window in front"}' }
      }
      "virtual" { $v = [System.Windows.Forms.SystemInformation]::VirtualScreen; $out = "{`"x`":$($v.X),`"y`":$($v.Y),`"w`":$($v.Width),`"h`":$($v.Height)}" }
      "fg" { $out = [Desk]::Fg() }
      "drag" { $p = $line.Split(" "); [Desk]::Drag([int]$p[1], [int]$p[2], [int]$p[3], [int]$p[4], [int]$p[5], [int]$p[6]); $out = '{"ok":true}' }
      "lasso" { $p = $line.Split(" "); [Desk]::Lasso([int]$p[1], [int]$p[2], [int]$p[3]); $out = '{"ok":true}' }
      "rclick" { [Desk]::RClick([int]$a[1], [int]$a[2]); $out = '{"ok":true}' }
      "key" { [Desk]::Tap([byte][int]$a[1]); $out = '{"ok":true}' }
      "hotkey" { [Desk]::Hotkey(); $out = '{"ok":true}' }
      "overlays" { $out = "{`"count`":$([Desk]::Overlays().Count)}" }
      "overlayinfo" { $out = "{`"windows`":$([Desk]::OverlayInfo())}" }
      "clip" {
        if ([System.Windows.Forms.Clipboard]::ContainsImage()) {
          $img = [System.Windows.Forms.Clipboard]::GetImage()
          $out = "{`"image`":true,`"w`":$($img.Width),`"h`":$($img.Height)}"; $img.Dispose()
        } else { $out = '{"image":false}' }
      }
      "clipclear" { $out = "{`"ok`":$(if ([Desk]::ClipClear()) { 'true' } else { 'false' })}" }
      "shot" {
        $v = [System.Windows.Forms.SystemInformation]::VirtualScreen
        $bmp = New-Object System.Drawing.Bitmap $v.Width, $v.Height
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($v.X, $v.Y, 0, 0, $bmp.Size)
        $bmp.Save($line.Substring(5), [System.Drawing.Imaging.ImageFormat]::Png)
        $g.Dispose(); $bmp.Dispose(); $out = '{"ok":true}'
      }
      "freeze" { $out = [Desk]::Freeze([int]$a[1]) }
      "res" { $out = [Desk]::Res([int]$a[1], [int]$a[2]); Start-Sleep -Milliseconds 800 }
      "type" { [Desk]::TypeText($line.Substring(5)); $out = '{"ok":true}' }
      "style" { $out = [Desk]::Style($line.Substring(6)) }
      "notepadtext" {
        $g = Get-Process notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
        $out = @{ text = $(if ($g) { [Desk]::TextIn($g.MainWindowHandle) } else { $null }); wraps = $(if ($g) { [Desk]::Wraps($g.MainWindowHandle) } else { $null }) } | ConvertTo-Json -Compress
      }
      "menu" { $out = [Desk]::MenuLine($line.Substring(5)) }
      "cpu" {
        $of = { param($n) $s = 0.0; foreach ($p in @(Get-Process $n -ErrorAction SilentlyContinue)) { if ($p.CPU) { $s += $p.CPU } }; $s }
        $l0 = & $of 'lens-ui'; $p0 = & $of 'msedgewebview2'; $sw = [System.Diagnostics.Stopwatch]::StartNew()
        Start-Sleep -Seconds ([int]$a[1])
        $t = $sw.Elapsed.TotalSeconds; $l1 = & $of 'lens-ui'; $p1 = & $of 'msedgewebview2'
        $out = @{ lens = [math]::Round(100 * ($l1 - $l0) / $t, 1); pages = [math]::Round(100 * ($p1 - $p0) / $t, 1); cores = [Environment]::ProcessorCount } | ConvertTo-Json -Compress
      }
      "jpg" {
        $v = [System.Windows.Forms.SystemInformation]::VirtualScreen
        $bmp = New-Object System.Drawing.Bitmap $v.Width, $v.Height
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($v.X, $v.Y, 0, 0, $bmp.Size)
        $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $q = New-Object System.Drawing.Imaging.EncoderParameters 1
        $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$a[1])
        $bmp.Save($a[2], $enc, $q)
        $g.Dispose(); $bmp.Dispose(); $out = '{"ok":true}'
      }
      default { $out = "{`"ok`":false,`"error`":`"unknown command`"}" }
    }
  } catch { $out = "{`"ok`":false,`"error`":`"$($_.Exception.Message -replace '"', "'")`"}" }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
