import type { Metadata } from 'next';
import { Instrument_Sans, Instrument_Serif, Spline_Sans_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Autoalojadas en build por next/font: ninguna peticion a Google en runtime.
const display = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-instrument-serif',
});
const ui = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-instrument-sans',
});
const mono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-spline-mono',
});

export const metadata: Metadata = {
  title: 'arIA: practica inglés hablando',
  description:
    'Practica conversación en inglés por voz con un tutor de IA que te corrige en español.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${ui.variable} ${mono.variable}`}>
      <body className="font-ui antialiased">{children}</body>
    </html>
  );
}
