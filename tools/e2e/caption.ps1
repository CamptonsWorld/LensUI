# Window-button helper for tests/e2e/caption.mjs (docs/WINDOW_STYLING.md, "Lens sets the colour,
# then paints"). Reads one command per line on stdin and answers one JSON line per command.
#
#   find PID                  -> {"hwnd":..} the process's largest visible top-level window (0 if none yet)
#   findclass CLASS           -> {"hwnd":..} the largest visible top-level window of a class prefix
#   place HWND X Y W H        -> restores, moves and sizes the window
#   front HWND                -> brings the window to the front (Alt tap so Windows allows it)
#   info HWND                 -> {"class","pid","x","y","r","b"} (visible frame)
#   scan                      -> {"overlays":[{x,y,w,h,target,targetClass,targetPid,rows,worst,badRows}]}
#       every visible Lens window-button overlay, the window under it (by geometry: same top and
#       right edge), and a pixel check: each overlay row's background (its most common colour)
#       against the real title bar just left of the overlay on that row. `worst` is the largest
#       channel difference over all rows, `badRows` how many rows differ by more than 2. `panel`:
#       the app has a panel over its title bar there, so the rows are compared with each other.
#   shot PATH X Y W H         -> PNG of a screen rectangle (for the failure report)
#   state HWND                -> {"exists","visible","iconic","zoomed","dpi"}
#   restore HWND              -> un-minimises / un-maximises the window
#   move X Y                  -> moves the real cursor
#   click X Y                 -> left click with the real cursor at X,Y
#
# Motion checks (docs/WINDOW_STYLING.md, "Window buttons never trail their window"). Each samples
# the window and its overlay (found by the `LensCaptionTarget` property the engine sets) every
# millisecond or so and answers
#   {"samples","stale","maxStaleMs","settleMs","endShown",...}
# where a sample is stale when the overlay is visible but not flush with the window's top-right
# corner (1 px tolerance for the border inset), not directly above it in the stack, or its window
# is gone; `maxStaleMs` is the longest run of stale samples and `settleMs` how long after the
# motion ended the overlay was back in place (-1: never, within the watch). `firstBackMs` is when
# it was first back in place after the motion (it can step aside again later, when the app repaints
# its title bar) and `endTick` the motion's end on Windows' tick clock (the engine trace's clock).
#   movewatch HWND DX DY STEPS  -> moves the window by code (SetWindowPos), one step a frame
#   sizewatch HWND DW DH STEPS  -> resizes it by code, one step a frame
#   dragwatch HWND DX DY STEPS  -> drags its title bar with the real mouse (a plain caption point
#                                  found by WM_NCHITTEST); {"skipped":true} if none
#   statewatch HWND max|restore|left|right -> maximise / restore (ShowWindow) or snap (Win+arrow)
#   zwatch HWND OTHER           -> brings OTHER to the front, then HWND again
#
# While an app repaints its title bar, or just after a focus change, the engine keeps an unseen
# overlay that only catches clicks (it has the `LensCaptionGuard` property). Nobody can see it, so
# `scan` leaves it out and the watches don't count it as buttons being back; out of place, it is as
# stale as a visible one.
#
#   gapclick HWND OTHER FROMRIGHT -> with OTHER in front and the pointer FROMRIGHT px in from the
#       right edge of HWND's buttons, brings HWND to the front and clicks in the moment the buttons
#       are not on show: {"gap": it caught such a moment,"after": ms after the focus change,
#       "under": the class of the window that got the click}
#   rows X Y W H              -> {"rows":[..]} the screen there, each row as runs of colours, rows
#                                that repeat the one above counted (for the failure report)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Cap {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte sc, uint f, IntPtr e);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
  public static string State(IntPtr h) {
    bool e = IsWindow(h);
    return "{\"exists\":" + (e ? "true" : "false") + ",\"visible\":" + (e && IsWindowVisible(h) ? "true" : "false") + ",\"iconic\":" + (e && IsIconic(h) ? "true" : "false") + ",\"zoomed\":" + (e && IsZoomed(h) ? "true" : "false") + ",\"dpi\":" + (e ? GetDpiForWindow(h) : 0) + "}";
  }
  public static void Click(int x, int y) { SetCursorPos(x, y); System.Threading.Thread.Sleep(120); mouse_event(2, 0, 0, 0, IntPtr.Zero); System.Threading.Thread.Sleep(60); mouse_event(4, 0, 0, 0, IntPtr.Zero); }
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);

  public static RECT Frame(IntPtr h) {
    RECT r;
    if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r);
    return r;
  }
  public static string Class(IntPtr h) { var sb = new StringBuilder(256); GetClassNameW(h, sb, 256); return sb.ToString(); }
  static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  static bool Top(IntPtr h) { return IsWindowVisible(h) && !IsIconic(h) && GetWindow(h, 4) == IntPtr.Zero; }

  public static long Find(uint pid, string cls) {
    IntPtr best = IntPtr.Zero; long area = 0;
    EnumWindows((h, l) => {
      if (!Top(h)) return true;
      if (pid != 0 && Pid(h) != pid) return true;
      if (cls != null && !Class(h).StartsWith(cls, StringComparison.OrdinalIgnoreCase)) return true;
      var r = Frame(h); long a = (long)(r.R - r.L) * (r.B - r.T);
      if (a > area && (r.R - r.L) > 200) { area = a; best = h; }
      return true;
    }, IntPtr.Zero);
    return best.ToInt64();
  }
  public static void Place(IntPtr h, int x, int y, int w, int hh) { ShowWindow(h, 9); SetWindowPos(h, IntPtr.Zero, x, y, w, hh, 0x0014); }
  public static void Front(IntPtr h) { keybd_event(0x12, 0, 0, IntPtr.Zero); keybd_event(0x12, 0, 2, IntPtr.Zero); ShowWindow(h, 9); SetForegroundWindow(h); }
  public static string Info(IntPtr h) {
    var r = Frame(h);
    return "{\"class\":\"" + Class(h).Replace("\\", "\\\\").Replace("\"", "'") + "\",\"pid\":" + Pid(h) + ",\"x\":" + r.L + ",\"y\":" + r.T + ",\"r\":" + r.R + ",\"b\":" + r.B + "}";
  }

  static int D(int a, int b) {
    int d = 0;
    for (int s = 0; s < 24; s += 8) d = Math.Max(d, Math.Abs(((a >> s) & 255) - ((b >> s) & 255)));
    return d;
  }
  static int Mode(int[] px) {
    var n = new Dictionary<int, int>(); int best = 0, bc = -1;
    foreach (var p in px) { int c; n.TryGetValue(p, out c); n[p] = ++c; if (c > bc) { bc = c; best = p; } }
    return best;
  }
  static int Median(List<int> px) { px.Sort((a, b) => (((a >> 16) & 255) + ((a >> 8) & 255) + (a & 255)).CompareTo(((b >> 16) & 255) + ((b >> 8) & 255) + (b & 255))); return px[px.Count / 2]; }

  // The strip as runs of colours (RRGGBBxN), for the report.
  static string Runs(List<int> px) {
    var sb = new StringBuilder();
    int i = 0, n = 0;
    while (i < px.Count && n < 10) {
      int j = i + 1;
      while (j < px.Count && D(px[j], px[i]) <= 4) j++;
      sb.Append((n > 0 ? " " : "") + px[i].ToString("X6") + "x" + (j - i));
      i = j; n++;
    }
    return sb.ToString();
  }
  public static string Scan() {
    var overlays = new List<IntPtr>();
    var targets = new List<IntPtr>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var c = Class(h);
      if (c == "LensNativeCaptionOverlay") { if (!Guard(h)) overlays.Add(h); }
      else if (Top(h)) targets.Add(h);
      return true;
    }, IntPtr.Zero);
    var sb = new StringBuilder("{\"overlays\":[");
    bool first = true;
    foreach (var o in overlays) {
      RECT r; GetWindowRect(o, out r);
      int w = r.R - r.L, h = r.B - r.T;
      if (w <= 0 || h <= 0) continue;
      // The engine names each overlay's window on it (LensCaptionTarget); geometry is the fallback.
      IntPtr t = GetPropW(o, "LensCaptionTarget");
      if (t == IntPtr.Zero) foreach (var c in targets) { var f = Frame(c); if (Math.Abs(f.R - r.R) <= 2 && Math.Abs(f.T - r.T) <= 2) { t = c; break; } }
      // The title bar just left of the overlay (40 px, starting 6 px out) on every row.
      int sx = r.L - 46, sw = 40;
      int worst = 0, bad = 0, rows = 0, wy = -1, wo = 0, ws = 0;
      string runs = ""; bool panel = false;
      using (var bmp = new Bitmap(w + 46, h, PixelFormat.Format32bppArgb)) {
        // While Lens reads the title bar through an overlay it hides that overlay from screen
        // captures for a few ms (people still see it): a capture then shows the native buttons
        // underneath, not what is on screen. Capture again until the overlay was in it.
        for (int tries = 0; tries < 20; tries++) {
          uint a0, a1;
          GetWindowDisplayAffinity(o, out a0);
          using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(sx, r.T, 0, 0, bmp.Size);
          GetWindowDisplayAffinity(o, out a1);
          if (a0 == 0 && a1 == 0) break;
          System.Threading.Thread.Sleep(15);
        }
        // An app can open a panel over its own title bar, under its window controls (VS Code): the
        // strip then shows the panel's shadow, edge and inside, not the title bar. The sign is an
        // edge between two plain rows, away from the top and bottom two. The buttons must then be
        // one even colour (none of the panel drawn across them), so their middle row is the
        // reference, and `panel` says so.
        var sm = new int[h]; var sp = new bool[h]; var om = new int[h];
        for (int y = 0; y < h; y++) {
          var s0 = new int[sw]; for (int x = 0; x < sw; x++) s0[x] = bmp.GetPixel(x, y).ToArgb() & 0xFFFFFF;
          var o0 = new int[w]; for (int x = 0; x < w; x++) o0[x] = bmp.GetPixel(46 + x, y).ToArgb() & 0xFFFFFF;
          sm[y] = Mode(s0); om[y] = Mode(o0);
          int n0 = 0; foreach (var c in s0) if (D(c, sm[y]) <= 4) n0++;
          sp[y] = n0 * 100 >= sw * 85;
        }
        for (int y = 3; y < h - 2; y++) if (sp[y - 1] && sp[y] && D(sm[y - 1], sm[y]) > 6) panel = true;
        for (int y = 0; y < h; y++) {
          var strip = new List<int>();
          for (int x = 0; x < sw; x++) strip.Add(bmp.GetPixel(x, y).ToArgb() & 0xFFFFFF);
          var row = new int[w];
          for (int x = 0; x < w; x++) row[x] = bmp.GetPixel(46 + x, y).ToArgb() & 0xFFFFFF;
          int mo = Mode(row), me = Median(strip);
          // A strip that isn't one colour (a gradient, a tab edge, an icon) is no reference: the
          // overlay can't match it and the row says nothing either way.
          int near = 0; foreach (var c in strip) if (D(c, me) <= 4) near++;
          if (panel) me = om[h / 2];
          else if (near * 10 < sw * 6) continue;
          int d = D(mo, me);
          if (d > worst) { worst = d; wy = y; wo = mo; ws = me; runs = Runs(strip); }
          if (d > 2) bad++; rows++;
        }
      }
      if (!first) sb.Append(","); first = false;
      string tc = t == IntPtr.Zero ? "" : Class(t).Replace("\\", "\\\\").Replace("\"", "'");
      sb.Append("{\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + w + ",\"h\":" + h + ",\"target\":" + t.ToInt64() + ",\"targetClass\":\"" + tc + "\",\"targetPid\":" + (t == IntPtr.Zero ? 0 : Pid(t)) + ",\"rows\":" + rows + ",\"worst\":" + worst + ",\"panel\":" + (panel ? "true" : "false") + ",\"badRows\":" + bad + ",\"worstRow\":" + wy + ",\"overlayRgb\":\"" + wo.ToString("X6") + "\",\"titleRgb\":\"" + ws.ToString("X6") + "\",\"stripRuns\":\"" + runs + "\"}");
    }
    sb.Append("]}");
    return sb.ToString();
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetPropW(IntPtr h, string name);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint p);
  [DllImport("kernel32.dll")] public static extern ulong GetTickCount64();

  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  static bool Guard(IntPtr h) { return GetPropW(h, "LensCaptionGuard") != IntPtr.Zero; }
  static bool OnShow(IntPtr h) { return h != IntPtr.Zero && IsWindowVisible(h) && !Guard(h); }
  public static string GapClick(IntPtr t, IntPtr other, int fromRight) {
    timeBeginPeriod(1);
    Front(other); System.Threading.Thread.Sleep(1500);
    var ov = OverlayOf(t);
    if (!OnShow(ov)) return "{\"gap\":false,\"after\":-1,\"under\":\"\"}";
    RECT r; GetWindowRect(ov, out r);
    var p = new POINT(); p.X = r.R - fromRight; p.Y = (r.T + r.B) / 2;
    SetCursorPos(p.X, p.Y); System.Threading.Thread.Sleep(150);
    var sw = System.Diagnostics.Stopwatch.StartNew();
    Front(t);
    bool gap = false;
    while (sw.ElapsedMilliseconds < 600) { if (!OnShow(ov)) { gap = true; break; } System.Threading.Thread.Sleep(1); }
    if (!gap) return "{\"gap\":false,\"after\":-1,\"under\":\"\"}";
    // The focus change raises the window over its own overlay, and Windows tells the engine a few ms
    // later. The gap lasts 150 ms or more: click inside it, not on that first edge.
    System.Threading.Thread.Sleep(30);
    if (OnShow(ov)) return "{\"gap\":false,\"after\":-1,\"under\":\"\"}";
    long after = sw.ElapsedMilliseconds;
    string under = Class(GetAncestor(WindowFromPoint(p), 2));
    mouse_event(2, 0, 0, 0, IntPtr.Zero); System.Threading.Thread.Sleep(20); mouse_event(4, 0, 0, 0, IntPtr.Zero);
    return "{\"gap\":true,\"after\":" + after + ",\"under\":\"" + under.Replace("\\", "\\\\").Replace("\"", "'") + "\"}";
  }
  public static string Rows(int x, int y, int w, int h) {
    var sb = new StringBuilder("{\"rows\":[");
    using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(x, y, 0, 0, bmp.Size);
      string last = null; int from = 0;
      for (int j = 0; j <= h; j++) {
        string s = null;
        if (j < h) { var px = new List<int>(); for (int i = 0; i < w; i++) px.Add(bmp.GetPixel(i, j).ToArgb() & 0xFFFFFF); s = Runs(px); }
        if (last != null && s != last) { sb.Append((from > 0 ? "," : "") + "\"" + from + (j - 1 > from ? "-" + (j - 1) : "") + ": " + last + "\""); from = j; }
        last = s;
      }
    }
    return sb.Append("]}").ToString();
  }

  public static IntPtr OverlayOf(IntPtr target) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (Class(h) == "LensNativeCaptionOverlay" && GetPropW(h, "LensCaptionTarget") == target) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static int NcHit(IntPtr h, int x, int y) {
    IntPtr r;
    IntPtr lp = (IntPtr)(((y & 0xFFFF) << 16) | (x & 0xFFFF));
    if (SendMessageTimeoutW(h, 0x84, IntPtr.Zero, lp, 2, 200, out r) == IntPtr.Zero) return -1;
    return (int)r.ToInt64();
  }

  class Watch {
    public IntPtr T;
    public IntPtr Ov;
    public int Samples, Stale, Shown;
    public double MaxStale, StaleSince = -1, MotionEnd = -1, Settle = -1, FirstBack = -1;
    public bool EndShown;
    public string FirstStale = "";
    public System.Diagnostics.Stopwatch Sw = System.Diagnostics.Stopwatch.StartNew();
    public void Sample() {
      double now = Sw.Elapsed.TotalMilliseconds;
      if (Ov == IntPtr.Zero || !IsWindow(Ov)) Ov = OverlayOf(T);
      bool gone = !IsWindow(T) || !IsWindowVisible(T) || IsIconic(T);
      // Unseen but still catching clicks (`LensCaptionGuard`): not "back", yet it must be in place.
      bool on = Ov != IntPtr.Zero && IsWindowVisible(Ov);
      bool vis = on && !Guard(Ov);
      RECT f = Frame(T), o = new RECT();
      if (on) GetWindowRect(Ov, out o);
      bool aligned = on && Math.Abs(o.R - f.R) <= 1 && Math.Abs(o.T - f.T) <= 1;
      bool zok = on && GetWindow(T, 3) == Ov;
      bool stale = on && (gone || !aligned || !zok);
      Samples++;
      if (vis) Shown++;
      if (stale) {
        Stale++;
        if (StaleSince < 0) StaleSince = now;
        MaxStale = Math.Max(MaxStale, now - StaleSince);
        if (FirstStale == "") FirstStale = "at " + (int)now + " ms: " + (gone ? "window gone" : !aligned ? ("overlay " + o.L + "," + o.T + "-" + o.R + " vs frame " + f.L + "," + f.T + "-" + f.R) : "not directly above its window");
      } else StaleSince = -1;
      bool good = vis && !stale;
      if (MotionEnd >= 0 && Settle < 0 && good) Settle = now - MotionEnd;
      if (MotionEnd >= 0 && FirstBack < 0 && good) FirstBack = now - MotionEnd;
      if (MotionEnd >= 0 && !good) Settle = -1;
      EndShown = good;
    }
    public void For(double ms) { double end = Sw.Elapsed.TotalMilliseconds + ms; while (Sw.Elapsed.TotalMilliseconds < end) { Sample(); System.Threading.Thread.Sleep(1); } }
    public void End() { MotionEnd = Sw.Elapsed.TotalMilliseconds; Settle = -1; FirstBack = -1; }
    public ulong Tick0 = GetTickCount64();
    public string Json(string extra) {
      return "{\"tick0\":" + Tick0 + ",\"tick1\":" + GetTickCount64() + ",\"samples\":" + Samples + ",\"stale\":" + Stale + ",\"shown\":" + Shown + ",\"maxStaleMs\":" + (int)Math.Ceiling(MaxStale) + ",\"settleMs\":" + (int)Settle + ",\"firstBackMs\":" + (int)FirstBack + ",\"endTick\":" + (MotionEnd < 0 ? 0 : Tick0 + (ulong)MotionEnd) + ",\"endShown\":" + (EndShown ? "true" : "false") + ",\"firstStale\":\"" + FirstStale + "\"" + extra + "}";
    }
  }
  static Watch Start(IntPtr t) { timeBeginPeriod(1); var w = new Watch(); w.T = t; w.Ov = OverlayOf(t); w.For(150); return w; }

  public static string MoveWatch(IntPtr t, int dx, int dy, int steps, bool size) {
    var w = Start(t);
    RECT r; GetWindowRect(t, out r);
    for (int i = 1; i <= steps; i++) {
      if (size) SetWindowPos(t, IntPtr.Zero, 0, 0, r.R - r.L + dx * i, r.B - r.T + dy * i, 0x0002 | 0x0004 | 0x0010);
      else SetWindowPos(t, IntPtr.Zero, r.L + dx * i, r.T + dy * i, 0, 0, 0x0001 | 0x0004 | 0x0010);
      w.For(16);
    }
    w.End(); w.For(1200);
    return w.Json("");
  }
  public static string DragWatch(IntPtr t, int dx, int dy, int steps) {
    var f = Frame(t);
    double s = GetDpiForWindow(t) / 96.0;
    int px = -1, py = f.T + (int)(10 * s);
    for (int x = f.R - (int)(170 * s); x > f.L + (int)(40 * s); x -= (int)Math.Max(1, 6 * s)) { if (NcHit(t, x, py) == 2) { px = x; break; } }
    if (px < 0) return "{\"skipped\":true}";
    // VS Code now and then ignores the first press on its title bar (it was still settling from
    // the previous step): one more try, a little further left, before calling it a failed drag.
    // The watch covers both tries.
    var w = Start(t);
    var g = f;
    for (int attempt = 0; attempt < 2 && g.L == f.L && g.T == f.T; attempt++) {
      int ax = px - attempt * (int)(60 * s);
      if (NcHit(t, ax, py) != 2) ax = px;
      SetCursorPos(ax, py); w.For(attempt == 0 ? 80 : 300);
      mouse_event(2, 0, 0, 0, IntPtr.Zero); w.For(60);
      for (int i = 1; i <= steps; i++) { SetCursorPos(ax + dx * i, py + dy * i); w.For(16); }
      w.For(60);
      mouse_event(4, 0, 0, 0, IntPtr.Zero);
      w.For(attempt == 0 ? 200 : 0);
      g = Frame(t);
    }
    w.End(); w.For(1200);
    g = Frame(t);
    return w.Json(",\"moved\":" + (g.L != f.L || g.T != f.T ? "true" : "false") + ",\"at\":\"" + px + "," + py + "\"");
  }
  public static string StateWatch(IntPtr t, string mode) {
    var w = Start(t);
    if (mode == "max") ShowWindow(t, 3);
    else if (mode == "restore") ShowWindow(t, 9);
    else {
      keybd_event(0x12, 0, 0, IntPtr.Zero); keybd_event(0x12, 0, 2, IntPtr.Zero); SetForegroundWindow(t); w.For(150);
      byte k = (byte)(mode == "left" ? 0x25 : 0x27);
      keybd_event(0x5B, 0, 0, IntPtr.Zero); keybd_event(k, 0, 1, IntPtr.Zero); keybd_event(k, 0, 3, IntPtr.Zero); keybd_event(0x5B, 0, 2, IntPtr.Zero);
      w.For(200);
      keybd_event(0x1B, 0, 0, IntPtr.Zero); keybd_event(0x1B, 0, 2, IntPtr.Zero); // dismiss Snap Assist
    }
    // 2 s, not 1.5: browsers and VS Code repaint their title bar up to ~1.3 s after a maximise
    // (the buttons step aside and come back); the watch must see them come back.
    w.End(); w.For(2000);
    return w.Json("");
  }
  public static string ZWatch(IntPtr t, IntPtr other) {
    var w = Start(t);
    Front(other); w.For(700);
    Front(t);
    w.End(); w.For(1000);
    return w.Json("");
  }

  public static void Shot(string path, int x, int y, int w, int h) {
    using (var bmp = new Bitmap(w, h)) { using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(x, y, 0, 0, bmp.Size); bmp.Save(path, ImageFormat.Png); }
  }
}
"@

while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line.Trim().Split(" ")
  try {
    switch ($a[0]) {
      "find" { "{""hwnd"":$([Cap]::Find([uint32]$a[1], $null))}" }
      "findclass" { "{""hwnd"":$([Cap]::Find(0, $a[1]))}" }
      "place" { [Cap]::Place([IntPtr][int64]$a[1], [int]$a[2], [int]$a[3], [int]$a[4], [int]$a[5]); "{""ok"":true}" }
      "front" { [Cap]::Front([IntPtr][int64]$a[1]); "{""ok"":true}" }
      "info" { [Cap]::Info([IntPtr][int64]$a[1]) }
      "scan" { [Cap]::Scan() }
      "state" { [Cap]::State([IntPtr][int64]$a[1]) }
      "restore" { [Cap]::ShowWindow([IntPtr][int64]$a[1], 9) | Out-Null; "{""ok"":true}" }
      "move" { [Cap]::SetCursorPos([int]$a[1], [int]$a[2]) | Out-Null; "{""ok"":true}" }
      "click" { [Cap]::Click([int]$a[1], [int]$a[2]); "{""ok"":true}" }
      "movewatch" { [Cap]::MoveWatch([IntPtr][int64]$a[1], [int]$a[2], [int]$a[3], [int]$a[4], $false) }
      "sizewatch" { [Cap]::MoveWatch([IntPtr][int64]$a[1], [int]$a[2], [int]$a[3], [int]$a[4], $true) }
      "dragwatch" { [Cap]::DragWatch([IntPtr][int64]$a[1], [int]$a[2], [int]$a[3], [int]$a[4]) }
      "statewatch" { [Cap]::StateWatch([IntPtr][int64]$a[1], $a[2]) }
      "zwatch" { [Cap]::ZWatch([IntPtr][int64]$a[1], [IntPtr][int64]$a[2]) }
      "gapclick" { [Cap]::GapClick([IntPtr][int64]$a[1], [IntPtr][int64]$a[2], [int]$a[3]) }
      "rows" { [Cap]::Rows([int]$a[1], [int]$a[2], [int]$a[3], [int]$a[4]) }
      "shot" { [Cap]::Shot($a[1], [int]$a[2], [int]$a[3], [int]$a[4], [int]$a[5]); "{""ok"":true}" }
      default { "{""error"":""unknown command""}" }
    }
  } catch {
    "{""error"":""$($_.Exception.Message -replace '"', "'")""}"
  }
  [Console]::Out.Flush()
}
