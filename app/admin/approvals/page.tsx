"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";

type ApplicationStatus = "pending" | "approved" | "rejected";

type SellerApplication = {
  id: string;
  user_id: string;
  maker_name: string;
  city: string;
  contact_email: string;
  portfolio_url: string;
  craft_description: string;
  status: ApplicationStatus;
  rejection_reason: string | null;
  submitted_at: string;
  reviewed_at: string | null;
};

const statusTabs: ApplicationStatus[] = ["pending", "approved", "rejected"];

export default function AdminApprovalsPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeStatus, setActiveStatus] = useState<ApplicationStatus>("pending");
  const [applications, setApplications] = useState<SellerApplication[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function checkAdmin() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();
        if (userError) throw new Error(userError.message);
        if (!user) {
          setIsAdmin(false);
          return;
        }

        const { data, error } = await supabase.rpc("is_admin");
        if (error) throw new Error(error.message);
        if (active) setIsAdmin(data === true);
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "We couldn't verify admin access."
          );
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    void checkAdmin();
    return () => {
      active = false;
    };
  }, []);

  const loadApplications = useCallback(async () => {
    setListLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase
      .from("seller_applications")
      .select(
        "id, user_id, maker_name, city, contact_email, portfolio_url, craft_description, status, rejection_reason, submitted_at, reviewed_at"
      )
      .eq("status", activeStatus)
      .order("submitted_at", { ascending: activeStatus === "pending" });

    if (error) {
      setErrorMessage(error.message);
    } else {
      setApplications(data || []);
    }
    setListLoading(false);
  }, [activeStatus]);

  useEffect(() => {
    if (isAdmin) void loadApplications();
  }, [isAdmin, loadApplications]);

  async function reviewApplication(
    application: SellerApplication,
    decision: "approved" | "rejected"
  ) {
    setErrorMessage("");
    setSuccessMessage("");
    const rejectionReason = rejectionReasons[application.id]?.trim() || "";

    if (decision === "rejected" && rejectionReason.length < 3) {
      setErrorMessage("Add a short reason before declining an application.");
      return;
    }

    setReviewingId(application.id);
    const { error } = await supabase.rpc("review_seller_application", {
      p_application_id: application.id,
      p_decision: decision,
      p_rejection_reason: decision === "rejected" ? rejectionReason : null,
    });

    if (error) {
      setErrorMessage(error.message);
    } else {
      setSuccessMessage(
        decision === "approved"
          ? `${application.maker_name} is now approved to sell.`
          : `The application from ${application.maker_name} was declined.`
      );
      await loadApplications();
    }
    setReviewingId("");
  }

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
              Atelier Folk
            </p>
            <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
              Seller applications
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#666d65]">
              Review a maker’s practice and portfolio before granting access to
              publish dresses.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-full border border-[#dfe3da] bg-white px-4 py-2.5 text-sm font-medium text-[#465043] transition hover:bg-[#f4f7f1]"
          >
            Back to marketplace
          </Link>
        </div>

        {authLoading ? (
          <div role="status" className="rounded-2xl bg-white p-6 text-sm text-[#697265]">
            Checking admin access...
          </div>
        ) : !isAdmin ? (
          <div className="rounded-[1.5rem] border border-[#e6c9c4] bg-white p-6 sm:rounded-[2rem] sm:p-8">
            <h2 className="text-xl font-medium">Admin access required</h2>
            <p className="mt-2 text-sm leading-6 text-[#666d65]">
              This area is only available to designated Atelier Folk admins.
            </p>
            {errorMessage && (
              <p role="alert" className="mt-4 text-sm text-[#9a534d]">
                {errorMessage}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter applications">
              {statusTabs.map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={activeStatus === status}
                  onClick={() => setActiveStatus(status)}
                  className={`rounded-full px-4 py-2 text-sm font-medium capitalize transition ${
                    activeStatus === status
                      ? "bg-[#2f3b31] text-white"
                      : "border border-[#dfe3da] bg-white text-[#465043] hover:bg-[#f4f7f1]"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="mb-5 rounded-xl border border-[#e6c9c4] bg-[#fbf1ef] px-4 py-3 text-sm text-[#9a534d]"
              >
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p
                role="status"
                className="mb-5 rounded-xl border border-[#d8e3d5] bg-[#edf6ea] px-4 py-3 text-sm text-[#2f5035]"
              >
                {successMessage}
              </p>
            )}

            {listLoading ? (
              <div role="status" className="rounded-2xl bg-white p-6 text-sm text-[#697265]">
                Loading applications...
              </div>
            ) : applications.length === 0 ? (
              <div className="rounded-[1.5rem] border border-black/5 bg-white p-8 text-center sm:rounded-[2rem]">
                <p className="text-lg font-medium">No {activeStatus} applications</p>
                <p className="mt-2 text-sm text-[#777d73]">
                  Applications will appear here when makers submit them.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {applications.map((application) => (
                  <article
                    key={application.id}
                    className="rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_20px_60px_rgba(42,49,39,0.04)] sm:rounded-[2rem] sm:p-7"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#879080]">
                          {application.city} · {application.status}
                        </p>
                        <h2 className="mt-2 text-2xl font-medium tracking-[-0.04em]">
                          {application.maker_name}
                        </h2>
                        <a
                          href={`mailto:${application.contact_email}`}
                          className="mt-1 inline-block text-sm text-[#52644f] underline decoration-[#c4cbbf] underline-offset-4"
                        >
                          {application.contact_email}
                        </a>
                      </div>
                      <p className="text-xs text-[#899083]">
                        Submitted{" "}
                        {new Date(application.submitted_at).toLocaleDateString()}
                      </p>
                    </div>

                    <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-[#596356]">
                      {application.craft_description}
                    </p>
                    {application.portfolio_url && (
                      <a
                        href={application.portfolio_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-block break-all text-sm font-medium text-[#52644f] underline decoration-[#c4cbbf] underline-offset-4"
                      >
                        View portfolio
                      </a>
                    )}
                    {application.rejection_reason && (
                      <p className="mt-4 rounded-xl bg-[#fbf1ef] p-3 text-sm text-[#805c57]">
                        Previous review note: {application.rejection_reason}
                      </p>
                    )}

                    {activeStatus === "pending" && (
                      <div className="mt-6 border-t border-black/5 pt-5">
                        <label className="block text-sm font-medium text-[#4d544d]">
                          Decline reason
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={rejectionReasons[application.id] || ""}
                            onChange={(event) =>
                              setRejectionReasons((current) => ({
                                ...current,
                                [application.id]: event.target.value,
                              }))
                            }
                            placeholder="Tell the maker what needs clarification or improvement."
                            className="mt-2 w-full resize-y rounded-xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
                          />
                        </label>
                        <div className="mt-4 flex flex-wrap justify-end gap-3">
                          <button
                            type="button"
                            disabled={Boolean(reviewingId)}
                            onClick={() => void reviewApplication(application, "rejected")}
                            className="rounded-full border border-[#e6c9c4] px-5 py-2.5 text-sm font-medium text-[#9a534d] transition hover:bg-[#fbf1ef] disabled:opacity-50"
                          >
                            {reviewingId === application.id ? "Saving..." : "Decline"}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(reviewingId)}
                            onClick={() => void reviewApplication(application, "approved")}
                            className="rounded-full bg-[#2f3b31] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#202a23] disabled:opacity-50"
                          >
                            {reviewingId === application.id ? "Saving..." : "Approve seller"}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
