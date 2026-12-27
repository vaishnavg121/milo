import { spawn } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';

/** What Windows says about the networks this computer is in, and about Milo in its firewall. */
export type WindowsNetwork = {
  networks: { name: string; category: number; internet: boolean; ip: string[] }[];
  firewall: { bit: number; on: boolean; shut: boolean; open: boolean }[];
  /** Rules for this very program and what comes in. */
  rules: { allow: boolean; profiles: number; protocol: number; ports: string }[];
};
/** `public` and `blocked`: Windows keeps phones out. `unasked`: nobody has allowed or refused Milo yet. */
export type Reach = 'open' | 'public' | 'blocked' | 'unasked';
/** `kind`: the box in Windows' firewall page that counts for this network. */
export type Found = { reach: Reach; network: string; kind: 'private' | 'public' };

/** Windows numbers its firewall profiles 1 (work domain), 2 (private) and 4 (public), and network categories 2, 1 and 0. */
const PROFILE: Record<number, number> = { 0: 4, 1: 2, 2: 1 };
const TCP = 6;
const ANY = 256;

/** Whether a phone gets through to `port`, and the network that is in the way. null when Windows named none of these networks. */
export function reachOf(w: WindowsNetwork, addresses: string[], port: number): Found | null {
  const mine = w.networks.filter((n) => n.ip.some((ip) => addresses.includes(ip)));
  // Virtual adapters of this computer are often “public” too, but no phone is in them.
  const outside = mine.filter((n) => n.internet);
  const at = (bit: number): Exclude<Reach, 'public'> => {
    const wall = w.firewall.find((f) => f.bit === bit);
    const rules = w.rules.filter((r) => r.profiles & bit && [TCP, ANY].includes(r.protocol) && forPort(r.ports, port));
    const refused = wall?.shut || rules.some((r) => !r.allow);
    // A refusal wins over a permission, as in Windows itself.
    return wall && !wall.on ? 'open' : refused ? 'blocked' : rules.length || wall?.open ? 'open' : 'unasked';
  };
  const found = (outside.length ? outside : mine).map((n): Found => {
    const bit = PROFILE[n.category] ?? 4;
    const here = at(bit);
    // Calling the network private helps only when Milo is let in there.
    return { reach: here !== 'open' && bit === 4 && at(2) === 'open' ? 'public' : here, network: n.name, kind: bit === 4 ? 'public' : 'private' };
  });
  // The phone may be in any of them, so one closed door counts.
  return found.find((f) => f.reach !== 'open') || found[0] || null;
}
function forPort(ports: string, port: number) {
  if (!ports || ports === '*') return true;
  return ports.split(',').some((p) => {
    const [from, to = from] = p.trim().split('-').map(Number);
    return port >= from && port <= to;
  });
}

const answer = z.object({
  networks: z.array(z.object({ name: z.string(), category: z.number(), internet: z.boolean(), ip: z.array(z.string()) })),
  firewall: z.array(z.object({ bit: z.number(), on: z.boolean(), shut: z.boolean(), open: z.boolean() })),
  rules: z.array(z.object({ allow: z.boolean(), profiles: z.number(), protocol: z.number(), ports: z.string() })),
});
// Only reads. Milo never changes a network or a firewall rule.
const LOOK = `$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false
$wall=New-Object -ComObject HNetCfg.FwPolicy2
$exe=$env:MILO_PROGRAM
$firewall=@(1,2,4 | ForEach-Object { @{ bit=$_; on=[bool]$wall.FirewallEnabled($_); shut=[bool]$wall.BlockAllInboundTraffic($_); open=($wall.DefaultInboundAction($_) -eq 1) } })
$rules=@($wall.Rules | Where-Object { $_.Enabled -and $_.Direction -eq 1 -and $_.ApplicationName -and ([Environment]::ExpandEnvironmentVariables($_.ApplicationName) -ieq $exe) } | ForEach-Object { @{ allow=($_.Action -eq 1); profiles=[int]$_.Profiles; protocol=[int]$_.Protocol; ports=[string]$_.LocalPorts } })
$networks=@(Get-NetConnectionProfile | ForEach-Object { @{ name=[string]$_.Name; category=[int]$_.NetworkCategory; internet=([int]$_.IPv4Connectivity -eq 4); ip=@(Get-NetIPAddress -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.IPAddress }) } })
[Console]::Out.Write((ConvertTo-Json @{ networks=$networks; firewall=$firewall; rules=$rules } -Depth 4 -Compress))`;

/** null when it cannot be found out. */
export async function lookAtWindows(): Promise<WindowsNetwork | null> {
  if (process.platform !== 'win32') return null;
  const environment: NodeJS.ProcessEnv = { ...process.env, MILO_PROGRAM: process.execPath };
  delete environment.PSModulePath;
  return new Promise((resolve) => {
    const child = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', LOOK], { windowsHide: true, shell: false, env: environment, stdio: ['ignore', 'pipe', 'ignore'] });
    const parts: Buffer[] = [];
    const timer = setTimeout(() => child.kill(), 20_000);
    child.stdout.on('data', (d: Buffer) => parts.push(d));
    child.on('error', () => (clearTimeout(timer), resolve(null)));
    child.on('close', () => {
      clearTimeout(timer);
      try {
        resolve(answer.parse(JSON.parse(Buffer.concat(parts).toString('utf8'))));
      } catch {
        resolve(null);
      }
    });
  });
}
