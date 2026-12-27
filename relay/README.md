# Milo's relay

It brings a phone and a computer together when they are on different networks. It passes on encrypted bytes, cannot read them, and stores nothing. Without it, the phone app works in the same network only.

## Set it up once

1. Make a free account at cloudflare.com.
2. In this folder: `pnpm install`, then `pnpm exec wrangler login` and `pnpm run deploy`.
3. Copy the address it prints (`https://milo-relay.….workers.dev`) into Milo: Settings > Phone > Relay.
4. Phones learn the address the next time they connect in the same network. A phone added later has it from the code.

Try it here without an account: `pnpm test`, or `pnpm dev` for a relay on this computer.
