# Milo's relay

It brings a phone and a computer together when they are on different networks. For phones it passes on encrypted bytes, cannot read them, and stores nothing. Without it, the phone app works in the same network only.

## Set it up once

1. Pair in Settings > Phone on the computer while both devices are on the same Wi-Fi. Compare the six digits on both screens.
2. Make a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
3. In Milo choose Open Cloudflare setup or open [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/vaishnavg121/milo/tree/main/relay), connect GitHub when it asks, keep what is filled in, and choose to create and deploy. Cloudflare makes a small copy of this folder in your GitHub account and runs it from there.
4. Copy the address of the finished worker (`https://milo-relay.….workers.dev`) into Milo: Settings > Phone > Relay address. Choose Save and check and wait for Milo to confirm the connection.
5. Phones learn the address when they connect in the same network; one that is connected learns it at once. A phone added later has it from the code.
6. In phone Settings, check the address, turn off Wi-Fi and tap Test mobile data. Keep Milo running on the computer and the computer awake. After the test turn Wi-Fi back on.

If a connection stalls, choose Reconnect in Settings on either device. If the relay address changed, first reconnect on the same Wi-Fi to learn the new one.

Or by hand, in this folder: `pnpm install`, `pnpm exec wrangler login`, `pnpm run deploy`.

Try it here without an account: `pnpm test`, or `pnpm dev` for a relay on this computer.

## Sharing a chat

The same worker holds the chats that you share from Milo (from version 0.11.0-stage-a.61), encrypted on your computer before they are sent. The people you invite can add their own answers, up to 200 MB each, and with files (from a.62). It sees sizes, times and which device writes, not the words. “Stop and delete” in Milo empties the box. The people you invite connect only to this box, never to your computer.

If you set up the relay before, it does not know this yet: update your copy of this folder on GitHub, or deploy it once more, and Milo finds it at the same address. Your phone keeps working as before.
