import type { Metadata } from "next";
import BackendWarmup from "@/app/components/BackendWarmup";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Unconscious Mapper",
    template: "%s · Unconscious Mapper",
  },
  description: "Record inner experiences, interpret recurring imagery, and connect the symbols that shape your private archive.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <BackendWarmup />
        {children}
      </body>
    </html>
  );
}
