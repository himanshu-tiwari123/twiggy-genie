import Link from "next/link";

const paths = {
  bag: "M4 7h16l1 14H3L4 7Zm5 2V6a3 3 0 0 1 6 0v3",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  spark: "M10 4Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 4ZM19 2v6m-3-3h6",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0",
  mic: "M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  pin: "M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  leaf: "M5 18C-1 4 16 7 20 3c1 16-7 20-15 15Zm-2 3 11-10",
};
export function Icon({name}: {name: keyof typeof paths}) {
  return <svg aria-hidden="true" className="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export function Brand() {
  return <Link className="wordmark" href="/"><span><Icon name="spark"/></span>Twiggy <em>Genie</em></Link>;
}

export function Header({page}: {page: "home" | "chat" | "order" | "account" | "menu"}) {
  return <header className="mast"><Brand/><nav>
    {page !== "home" && <Link aria-current={page === "chat" ? "page" : undefined} href="/chat"><Icon name="spark"/>Ask Genie</Link>}
    <Link aria-current={page === "menu" ? "page" : undefined} href="/order?view=menu">Restaurants</Link>
    <Link aria-current={page === "order" ? "page" : undefined} href="/order"><Icon name="bag"/>My orders</Link>
    <Link aria-current={page === "account" ? "page" : undefined} href="/account"><Icon name="user"/>{page === "home" ? "Account" : "Preferences"}</Link>
  </nav></header>;
}
