"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";

type SellerApplication = {
  id: string;
  maker_name: string;
  city: string;
  contact_email: string;
  portfolio_url: string;
  craft_description: string;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  submitted_at: string;
};

type ApplicationForm = {
  makerName: string;
  city: string;
  contactEmail: string;
  portfolioUrl: string;
  craftDescription: string;
};

const emptyForm: ApplicationForm = {
  makerName: "",
  city: "",
  contactEmail: "",
  portfolioUrl: "",
  craftDescription: "",
};

export default function SellerVerificationPage() {
  const router = useRouter();
  const [form, setForm] = useState<ApplicationForm>(emptyForm);
  const [application, setApplication] = useState<SellerApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadApplication() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw new Error(userError.message);
        if (!user) {
          router.replace("/login");
          return;
        }

        const [{ data: profile, error: profileError }, { data, error }] =
          await Promise.all([
            supabase
              .from("profiles")
              .select("name, city")
              .eq("id", user.id)
              .maybeSingle(),
            supabase
              .from("seller_applications")
              .select(
                "id, maker_name, city, contact_email, portfolio_url, craft_description, status, rejection_reason, submitted_at"
              )
              .eq("user_id", user.id)
              .maybeSingle(),
          ]);

        if (profileError) throw new Error(profileError.message);
        if (error) throw new Error(error.message);
        if (!active) return;

        setApplication(data);
        setForm(
          data
            ? {
                makerName: data.maker_name,
                city: data.city,
                contactEmail: data.contact_email,
                portfolioUrl: data.portfolio_url || "",
                craftDescription: data.craft_description,
              }
            : {
                ...emptyForm,
                makerName: profile?.name || "",
                city: profile?.city || "",
                contactEmail: user.email || "",
              }
        );
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "We couldn't load your seller application."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadApplication();
    return () => {
      active = false;
    };
  }, [router]);

  function updateForm(field: keyof ApplicationForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    const makerName = form.makerName.trim();
    const city = form.city.trim();
    const contactEmail = form.contactEmail.trim();
    const portfolioUrl = form.portfolioUrl.trim();
    const craftDescription = form.craftDescription.trim();

    if (makerName.length < 2 || city.length < 2) {
      setErrorMessage("Please enter your maker name and city.");
      return;
    }
    if (craftDescription.length < 30) {
      setErrorMessage("Please tell us a little more about your craft (at least 30 characters).");
      return;
    }
    if (portfolioUrl && !/^https?:\/\/.+/i.test(portfolioUrl)) {
      setErrorMessage("Portfolio links must start with https:// or http://.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.rpc("submit_seller_application", {
        p_maker_name: makerName,
        p_city: city,
        p_contact_email: contactEmail,
        p_portfolio_url: portfolioUrl,
        p_craft_description: craftDescription,
      });

      if (error) throw new Error(error.message);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw new Error(userError.message);
      if (!user) throw new Error("Please sign in again to view your application.");

      const { data, error: applicationError } = await supabase
        .from("seller_applications")
        .select(
          "id, maker_name, city, contact_email, portfolio_url, craft_description, status, rejection_reason, submitted_at"
        )
        .eq("user_id", user.id)
        .single();

      if (applicationError) throw new Error(applicationError.message);
      setApplication(data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't submit your application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const canEdit = !application || application.status === "rejected";

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />
      <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Seller community
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
            A thoughtful start to selling.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#666d65]">
            Tell us about your practice so our team can review your seller
            application. You can include a portfolio link, but we never ask for
            government ID or payment details here.
          </p>
        </div>

        {loading ? (
          <div className="rounded-[1.5rem] border border-black/5 bg-white p-6 text-sm text-[#697265]">
            Loading your application...
          </div>
        ) : application?.status === "approved" ? (
          <section className="rounded-[1.5rem] border border-[#d8e3d5] bg-white p-6 shadow-[0_20px_60px_rgba(42,49,39,0.05)] sm:rounded-[2rem] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54734f]">
              Seller approved
            </p>
            <h2 className="mt-3 text-2xl font-medium tracking-[-0.04em]">
              You’re ready to share your work.
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#666d65]">
              Your seller application was approved. You can now publish and
              manage dresses from your seller account.
            </p>
            <Link
              href="/share-work"
              className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#202a23]"
            >
              Share your work
            </Link>
          </section>
        ) : (
          <form
            onSubmit={submitApplication}
            className="space-y-6 rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_20px_60px_rgba(42,49,39,0.05)] sm:rounded-[2rem] sm:p-8"
          >
            {application?.status === "pending" && (
              <div className="rounded-2xl border border-[#e7dfc9] bg-[#faf7ed] p-4">
                <p className="font-medium text-[#74643d]">Application in review</p>
                <p className="mt-1 text-sm leading-6 text-[#756f60]">
                  We’ll review your details and update this page when a decision
                  is made. You can’t publish new dresses while approval is
                  pending.
                </p>
              </div>
            )}

            {application?.status === "rejected" && (
              <div className="rounded-2xl border border-[#e6c9c4] bg-[#fbf1ef] p-4">
                <p className="font-medium text-[#9a534d]">A little more information is needed</p>
                <p className="mt-1 text-sm leading-6 text-[#805c57]">
                  {application.rejection_reason ||
                    "Please review your details and submit an updated application."}
                </p>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#4d544d]">
                Maker or studio name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={!canEdit}
                  value={form.makerName}
                  onChange={(event) => updateForm("makerName", event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10 disabled:opacity-60"
                />
              </label>
              <label className="block text-sm font-medium text-[#4d544d]">
                City
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={!canEdit}
                  value={form.city}
                  onChange={(event) => updateForm("city", event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10 disabled:opacity-60"
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-[#4d544d]">
              Contact email
              <input
                required
                type="email"
                maxLength={254}
                disabled={!canEdit}
                value={form.contactEmail}
                onChange={(event) => updateForm("contactEmail", event.target.value)}
                className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10 disabled:opacity-60"
              />
            </label>

            <label className="block text-sm font-medium text-[#4d544d]">
              Portfolio or social link <span className="font-normal text-[#899083]">(optional)</span>
              <input
                type="url"
                maxLength={500}
                disabled={!canEdit}
                value={form.portfolioUrl}
                onChange={(event) => updateForm("portfolioUrl", event.target.value)}
                placeholder="https://"
                className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10 disabled:opacity-60"
              />
            </label>

            <label className="block text-sm font-medium text-[#4d544d]">
              Tell us about your craft
              <textarea
                required
                minLength={30}
                maxLength={2000}
                rows={5}
                disabled={!canEdit}
                value={form.craftDescription}
                onChange={(event) => updateForm("craftDescription", event.target.value)}
                placeholder="What do you make, how do you make it, and what inspires your work?"
                className="mt-2 w-full resize-y rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm leading-6 outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10 disabled:opacity-60"
              />
              <span className="mt-1 block text-xs font-normal text-[#899083]">
                {form.craftDescription.length}/2000 characters
              </span>
            </label>

            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-[#e6c9c4] bg-[#fbf1ef] px-4 py-3 text-sm text-[#9a534d]"
              >
                {errorMessage}
              </p>
            )}

            {canEdit && (
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#202a23] disabled:cursor-wait disabled:opacity-60"
              >
                {submitting
                  ? "Submitting application..."
                  : application?.status === "rejected"
                    ? "Resubmit for review"
                    : "Submit for review"}
              </button>
            )}
          </form>
        )}

        <p className="mt-5 text-center text-xs leading-5 text-[#899083]">
          Applications are reviewed by Atelier Folk. Approval is required before
          publishing new dresses.
        </p>
      </section>
    </main>
  );
}
