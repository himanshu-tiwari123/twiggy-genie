import { Header } from "../brand";
import { GenieChat } from "./genie-chat";

export default function ChatPage() {
  return (
    <main className="shell">
      <Header page="chat"/>
      <GenieChat />
    </main>
  );
}
