import Link from "next/link";
import { GenieChat } from "./genie-chat";

export default function ChatPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="text-xl font-black tracking-tight text-orange-800">✦ Twiggy Genie</Link>
        <nav className="flex gap-4 text-sm font-bold">
          <Link href="/order">My orders</Link><Link href="/account">Preferences</Link>
        </nav>
      </header>
      <GenieChat />
    </main>
  );
}
