# Milo's relay

It brings a phone and a computer together when they are on different networks. It passes on encrypted bytes, cannot read them, and stores nothing. Without it, the phone app works in the same network only.

## Set it up once

1. Make a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Open [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/vaishnavg121/milo/tree/main/relay), connect GitHub when it asks, keep what is filled in, and choose to create and deploy. Cloudflare makes a small copy of this folder in your GitHub account and runs it from there.
3. Copy the address of the finished worker (`https://milo-relay.….workers.dev`) into Milo: Settings > Phone > Relay address.
4. Phones learn the address when they connect in the same network; one that is connected learns it at once. A phone added later has it from the code.

Or by hand, in this folder: `pnpm install`, `pnpm exec wrangler login`, `pnpm run deploy`.

Try it here without an account: `pnpm test`, or `pnpm dev` for a relay on this computer.
