// Test double for the official Antigravity CLI (agy 1.5.16 surface, verified against the real
// CLI's help, `acp --login` text and ACP initialize response). No network, no Google, no models.
// State lives in FAKE_AGY_HOME/state.json so tests can observe and drive it.
import * as acp from '@agentclientprotocol/sdk';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable, Writable } from 'node:stream';
import path from 'node:path';

const home = process.env.FAKE_AGY_HOME || process.cwd();
const file = path.join(home, 'state.json');
const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { signedIn: 'none', log: [] });
const write = (s) => writeFileSync(file, JSON.stringify(s, null, 1));
const log = (entry) => {
  const s = read();
  s.log.push(entry);
  write(s);
};
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);

if (args[0] === '--version') {
  console.log('1.5.16');
} else if (args[0] === '--help') {
  console.error('Usage of agy.exe:\n  --model  Model\n\nAvailable subcommands:\n  acp             Start the Agent Client Protocol (ACP) stdio server\n  models          List available models\n  update          Update CLI');
} else if (args[0] === 'acp' && has('--help')) {
  console.error('Usage: agy.exe acp [flags]\n\nStart the Agent Client Protocol (ACP) stdio server\n\nFlags:\n  --disable-telemetry\n  --gemini-dir\n  --include-default-customizations\n  --login  Log in with Google interactively, then exit (ACP terminal auth)');
} else if (args[0] === 'acp' && has('--login')) {
  log('login-started');
  console.log('Open this link in a browser to log in with Google:\n');
  console.log('  https://accounts.google.com/o/oauth2/auth?client_id=fake-agy-fixture&redirect_uri=urn%3Aietf%3Awg%3Aoauth%3A2.0%3Aoob&response_type=code&state=fixture\n');
  console.log('Then paste the authorization code, or the full URL of the page you land on, and press Enter:');
  const rl = createInterface({ input: process.stdin });
  let answered = false;
  rl.on('line', (line) => {
    answered = true;
    rl.close();
    if (/^fixture-code/.test(line.trim())) {
      const s = read();
      s.signedIn = 'consumer';
      s.log.push('login-completed');
      write(s);
      console.log('Logged in.');
      process.exit(0);
    }
    console.log('login failed: invalid authorization code');
    process.exit(1);
  });
  rl.on('close', () => {
    if (!answered) {
      console.log('login cancelled: no authorization code was entered');
      process.exit(1);
    }
  });
} else if (args[0] === 'acp') {
  let authenticated = null;
  const options = (values) => [
    { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: values.model, options: [
      { value: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }, { value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' }] },
    { id: 'thought_level', name: 'Thinking Level', category: 'thought_level', type: 'select', currentValue: values.thought_level,
      options: (values.model === 'gemini-3.8-flash' ? ['low', 'medium', 'high'] : ['low', 'medium', 'high', 'xhigh']).map((v) => ({ value: v, name: v[0].toUpperCase() + v.slice(1) })) },
    { id: 'mode', name: 'Mode', category: 'mode', type: 'select', currentValue: values.mode, options: [
      { value: 'default', name: 'Default' }, { value: 'plan', name: 'Plan' }] },
  ];
  const sessions = new Map();
  const server = acp.agent({ name: 'fake-agy' })
    .onRequest('initialize', () => ({
      protocolVersion: 1,
      agentInfo: { name: 'Antigravity ACP Server', version: '1.5.16' },
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} }, auth: { logout: {} } },
      authMethods: [
        { id: 'oauth-personal', name: 'Log in with Google' },
        { id: 'oauth-business', name: 'Log in with Gemini Enterprise' },
        { id: 'gemini-api-key', name: 'Gemini API key' },
        { id: 'agent-platform', name: 'Gemini Enterprise Agent Platform' },
      ],
    }))
    .onRequest('authenticate', async ({ params }) => {
      log('authenticate:' + params.methodId);
      if (params.methodId === 'gemini-api-key') {
        if (!process.env.GEMINI_API_KEY) throw new acp.RequestError(-32000, 'Authentication required');
        authenticated = 'gemini-api-key';
        return {};
      }
      if (params.methodId === 'oauth-business') {
        if (read().signedIn !== 'business') {
          log('browser-opened');
          const end = Date.now() + 60000;
          while (read().signedIn !== 'business') {
            if (Date.now() > end) throw new acp.RequestError(-32000, 'Authentication required');
            await new Promise((r) => setTimeout(r, 100));
          }
        }
        authenticated = 'oauth-business';
        return {};
      }
      throw new acp.RequestError(-32602, 'Unsupported method in fixture');
    })
    .onRequest('logout', () => {
      const s = read();
      s.signedIn = 'none';
      s.log.push('logout');
      write(s);
      return {};
    })
    .onRequest('session/new', () => {
      if (!authenticated) {
        // Like the real CLI: an unauthenticated server silently uses the stored sign-in.
        if (read().signedIn === 'none') throw new acp.RequestError(-32000, 'Authentication required');
        log('unauthenticated-session:' + read().signedIn);
      } else log('session:' + authenticated);
      const id = 'fake-session-' + (sessions.size + 1);
      const values = { model: 'gemini-3.8-flash', thought_level: 'medium', mode: 'default' };
      sessions.set(id, values);
      return { sessionId: id, configOptions: options(values) };
    })
    .onRequest('session/resume', ({ params }) => {
      if (!authenticated) throw new acp.RequestError(-32000, 'Authentication required');
      const values = sessions.get(params.sessionId) || { model: 'gemini-3.8-flash', thought_level: 'medium', mode: 'default' };
      sessions.set(params.sessionId, values);
      return { configOptions: options(values) };
    })
    .onRequest('session/set_config_option', ({ params }) => {
      const values = sessions.get(params.sessionId);
      values[params.configId] = params.value;
      if (params.configId === 'model' && values.model === 'gemini-3.8-flash' && values.thought_level === 'xhigh') values.thought_level = 'high';
      log(`set:${params.configId}=${params.value}`);
      return { configOptions: options(values) };
    });
  server.connect(acp.ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
  // Like the real server: exit when the client closes the pipe.
  process.stdin.on('end', () => process.exit(0));
  process.stdin.on('close', () => process.exit(0));
} else if (args.length === 0) {
  // Like the real CLI: first ask whether to trust the folder it was started in.
  log('interactive-start:' + process.cwd());
  console.log('Antigravity CLI (fixture). Type /logout to sign out or /exit to quit.');
  console.log('Do you trust the files in ' + process.cwd() + '? Type yes or no.');
  const rl = createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    // Every line typed into the CLI is recorded, so tests can prove Milo never answers for the user.
    log('input:' + line.trim());
    if (line.trim() === 'no') {
      console.log('Not trusted. Exiting.');
      process.exit(0);
    } else if (line.trim() === '/logout') {
      const s = read();
      s.signedIn = 'none';
      s.log.push('slash-logout');
      write(s);
      console.log('Signed out.');
    } else if (line.trim() === '/exit') process.exit(0);
    else console.log('(fixture) ' + line);
  });
} else {
  console.error('fixture: unsupported arguments ' + args.join(' '));
  process.exit(2);
}
