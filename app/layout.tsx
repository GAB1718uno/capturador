import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Antigravity - Registro de Lápidas",
  description: "Digitalización y transcripción fiel de inscripciones funerarias",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
            <a href="/" className="text-xl font-bold tracking-tight text-slate-800">
              Antigravity
            </a>
            <nav className="flex space-x-4 text-sm font-medium">
              <a href="/" className="text-slate-600 hover:text-slate-900">
                Fichas
              </a>
              <a
                href="/captura"
                className="rounded-md bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800"
              >
                Nueva captura
              </a>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
