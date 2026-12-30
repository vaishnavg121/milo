# Runs a command on a Windows desktop of its own: its windows never appear and never take the focus.
# powershell -NoProfile -ExecutionPolicy Bypass -File scripts\hidden-desktop.ps1 "cmd.exe /c <file>.cmd"
param([string]$cmd)
Add-Type @"
using System;using System.Runtime.InteropServices;
public class H{
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct SI{public int cb;public string r;public string desktop;public string title;public int x,y,xs,ys,xc,yc,fill,flags;public short show,r2;public IntPtr r3,i,o,e;}
[StructLayout(LayoutKind.Sequential)]public struct PI{public IntPtr p,t;public int pid,tid;}
[DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]public static extern IntPtr CreateDesktop(string n,IntPtr a,IntPtr b,int f,uint acc,IntPtr s);
[DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]public static extern bool CreateProcess(string a,string c,IntPtr b,IntPtr d,bool inh,uint f,IntPtr env,string dir,ref SI si,out PI pi);
[DllImport("kernel32.dll")]public static extern uint WaitForSingleObject(IntPtr h,uint ms);
[DllImport("kernel32.dll")]public static extern bool GetExitCodeProcess(IntPtr h,out uint c);
public static int Run(string c){IntPtr d=CreateDesktop("milotest",IntPtr.Zero,IntPtr.Zero,0,0x10000000,IntPtr.Zero);if(d==IntPtr.Zero){Console.WriteLine("no desktop "+Marshal.GetLastWin32Error());return 98;}
SI s=new SI();s.cb=Marshal.SizeOf(s);s.desktop="winsta0\\milotest";PI p;if(!CreateProcess(null,c,IntPtr.Zero,IntPtr.Zero,false,0x08000000,IntPtr.Zero,null,ref s,out p)){Console.WriteLine("no process "+Marshal.GetLastWin32Error());return 99;}
WaitForSingleObject(p.p,0xFFFFFFFF);uint x;GetExitCodeProcess(p.p,out x);return (int)x;}}
"@
exit [H]::Run($cmd)
