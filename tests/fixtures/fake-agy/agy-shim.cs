// Test-only stand-in for agy.exe. Milo accepts only a real .exe, so this tiny launcher runs
// tests/fixtures/fake-agy/agy.mjs with Node, forwarding arguments, standard handles and the
// exit code. It never contacts Google and is never shipped.
using System;
using System.Diagnostics;
using System.IO;
using System.Text;

class FakeAgy
{
    static int Main(string[] args)
    {
        string self = Process.GetCurrentProcess().MainModule.FileName;
        string dir = Path.GetDirectoryName(self);
        string[] target = File.ReadAllLines(Path.Combine(dir, "agy-shim.txt"));
        var line = new StringBuilder(Quote(target[1]));
        foreach (var arg in args) { line.Append(' '); line.Append(Quote(arg)); }
        var info = new ProcessStartInfo(target[0], line.ToString()) { UseShellExecute = false };
        info.EnvironmentVariables["FAKE_AGY_HOME"] = dir;
        using (var child = Process.Start(info))
        {
            child.WaitForExit();
            return child.ExitCode;
        }
    }

    // Standard Windows command-line quoting (CommandLineToArgvW rules).
    static string Quote(string s)
    {
        if (s.Length > 0 && s.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return s;
        var b = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in s)
        {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') { b.Append('\\', slashes * 2 + 1); b.Append('"'); slashes = 0; continue; }
            b.Append('\\', slashes); slashes = 0; b.Append(c);
        }
        b.Append('\\', slashes * 2);
        b.Append('"');
        return b.ToString();
    }
}
