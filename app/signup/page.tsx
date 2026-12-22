"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";

export default function SignupPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function signup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.user) {
        const { error: profileError } = await supabase
          .from("profiles")
          .insert({
            id: data.user.id,
            name,
            email,
            city: "",
            phone: "",
            bio: "",
            profile_image: "",
          });

        if (profileError) {
          setErrorMessage(profileError.message);
          return;
        }
      }

      router.replace("/");

    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-ivory text-charcoal">
      <SiteHeader />

      <section className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-7xl items-center justify-center px-4 py-8 sm:px-5 sm:py-12 lg:px-8">
        <div className="w-full max-w-md rounded-[1.5rem] border border-black/5 bg-white p-6 shadow-[0_20px_60px_rgba(42,49,39,0.06)] sm:rounded-[2rem] sm:p-10">
          <div className="mb-7 inline-flex rounded-full border border-warm bg-ivory px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-ink">
            Atelier Folk
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
            Join the community
          </p>
          <h1 className="mt-2 text-3xl font-medium tracking-[-0.05em] sm:text-4xl">
            Create your account
          </h1>
          <p className="mt-3 leading-7 text-muted-ink">
            Find your place among people who love making and sharing.
          </p>

          <form onSubmit={signup} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-medium text-charcoal"
              >
                Your name
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How should we call you?"
                className="w-full rounded-xl border border-warm bg-ivory px-4 py-3 text-sm outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-charcoal"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-warm bg-ivory px-4 py-3 text-sm outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium text-charcoal"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
                className="w-full rounded-xl border border-warm bg-ivory px-4 py-3 text-sm outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-terracotta-soft bg-terracotta-soft px-4 py-3 text-sm text-terracotta-dark"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full border border-warm bg-terracotta px-5 py-2.5 text-sm font-medium text-white
                transition-all duration-300 ease-out
                hover:-translate-y-0.5 hover:scale-[1.02]
                hover:bg-terracotta-dark hover:shadow-lg hover:shadow-terracotta/20
                active:scale-[0.98]">
              {isLoading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-muted-ink">
            Already part of Atelier Folk?{" "}
            <Link
              href="/login"
              className="font-medium text-charcoal underline decoration-sage underline-offset-4 transition hover:text-terracotta"
            >
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
