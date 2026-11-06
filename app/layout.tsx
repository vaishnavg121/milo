import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Jev Forge — Local development studio',
  description: 'A local-first workspace for planned, verified development.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
