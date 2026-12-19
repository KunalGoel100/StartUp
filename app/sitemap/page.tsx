import Link from "next/link";
import { ArrowUpRight, Compass, LockKeyhole, Scissors, UserRound } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";

const linkStyle =
  "group flex items-start justify-between gap-4 rounded-2xl border border-[#e9e9e2] bg-white p-4 transition hover:border-[#cbd3c5] hover:bg-[#fcfcf9]";

const linkGroups = [
  {
    title: "Explore Atelier Folk",
    description: "Find thoughtful, handmade pieces and meet their makers.",
    icon: Compass,
    links: [
      { label: "Home and discover", href: "/", detail: "Browse the latest dresses and creators." },
      {
        label: "Dress details",
        href: "/#discover",
        detail: "Open a dress card to see photos, sizing, and its story.",
      },
      {
        label: "Creator profiles",
        href: "/#makers",
        detail: "Visit a creator profile from their work or profile link.",
      },
    ],
  },
  {
    title: "Your account",
    description: "Manage your profile, shopping bag, and orders.",
    icon: UserRound,
    links: [
      { label: "Sign in", href: "/login", detail: "Access your Atelier Folk account." },
      { label: "Create an account", href: "/signup", detail: "Join the maker and buyer community." },
      { label: "My profile", href: "/profile", detail: "Edit your profile and view your dresses." },
      { label: "Shopping bag", href: "/cart", detail: "Review saved dresses and place an order request." },
      { label: "Wishlist", href: "/wishlist", detail: "Find dresses you saved for later." },
      { label: "My orders", href: "/orders", detail: "Track order requests and seller updates." },
    ],
  },
  {
    title: "For makers",
    description: "Apply to sell, publish your work, and manage buyer requests.",
    icon: Scissors,
    links: [
      {
        label: "Seller verification",
        href: "/seller-verification",
        detail: "Apply for approval before publishing dresses.",
      },
      {
        label: "Share your work",
        href: "/share-work",
        detail: "Publish a dress after seller approval.",
      },
      {
        label: "Seller orders",
        href: "/seller-orders",
        detail: "Review and respond to customer order requests.",
      },
      {
        label: "Edit a dress",
        href: "/profile",
        detail: "Open My Dresses on your profile to edit a listing.",
      },
    ],
  },
];

export default function SitemapPage() {
  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Find your way
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
            Atelier Folk sitemap
          </h1>
          <p className="mt-4 text-base leading-7 text-[#666d65]">
            Browse the main areas of the marketplace. Seller tools require an
            account, and publishing requires seller approval.
          </p>
        </div>

        <div className="mt-9 grid gap-5 lg:grid-cols-2">
          {linkGroups.map(({ title, description, icon: Icon, links }) => (
            <section
              key={title}
              className="rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_20px_60px_rgba(42,49,39,0.04)] sm:rounded-[2rem] sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#eef0ea] text-[#596f55]">
                  <Icon size={18} />
                </span>
                <div>
                  <h2 className="text-xl font-medium tracking-[-0.03em]">{title}</h2>
                  <p className="mt-1 text-sm leading-6 text-[#777d73]">{description}</p>
                </div>
              </div>

              <ul className="mt-5 space-y-2">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className={linkStyle}>
                      <span>
                        <span className="block text-sm font-medium text-[#354034]">
                          {link.label}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-[#777d73]">
                          {link.detail}
                        </span>
                      </span>
                      <ArrowUpRight
                        size={16}
                        className="mt-0.5 shrink-0 text-[#8b9385] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="rounded-[1.5rem] border border-[#e7dfc9] bg-[#faf7ed] p-5 sm:rounded-[2rem] sm:p-7">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#74643d]">
                <LockKeyhole size={18} />
              </span>
              <div>
                <h2 className="text-xl font-medium tracking-[-0.03em]">Restricted area</h2>
                <p className="mt-1 text-sm leading-6 text-[#756f60]">
                  Platform administration is only available to designated admins.
                </p>
              </div>
            </div>
            <Link
              href="/admin/approvals"
              className={`${linkStyle} mt-5 border-[#e7dfc9]`}
            >
              <span>
                <span className="block text-sm font-medium text-[#554d38]">
                  Seller approval dashboard
                </span>
                <span className="mt-1 block text-xs leading-5 text-[#756f60]">
                  Review seller applications and record decisions.
                </span>
              </span>
              <ArrowUpRight size={16} className="mt-0.5 shrink-0 text-[#8b8064]" />
            </Link>
          </section>
        </div>
      </section>
    </main>
  );
}
