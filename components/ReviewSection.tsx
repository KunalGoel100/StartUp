"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { supabase } from "@/lib/supabase";

type ReviewTarget = "profile" | "dress";

type Review = {
  reviewer_id: string;
  reviewer_name: string;
  review_text: string;
  rating: number;
  created_at: string;
};

type ReviewRow = Omit<Review, "reviewer_name">;

type ReviewSectionProps = {
  targetType: ReviewTarget;
  targetId: string;
  ownerId: string;
  title: string;
  description: string;
  className?: string;
};

export default function ReviewSection({
  targetType,
  targetId,
  ownerId,
  title,
  description,
  className = "",
}: ReviewSectionProps) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewerId, setReviewerId] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const table = targetType === "profile" ? "reviews" : "dress_reviews";
  const targetColumn = targetType === "profile" ? "seller_id" : "dress_id";
  const ownReview = reviews.find((review) => review.reviewer_id === reviewerId);
  const isOwner = reviewerId === ownerId;

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setActionError("");
    setReviews([]);
    setReviewerId(null);
    setReviewerName("");

    try {
      const [authResult, reviewResult] = await Promise.all([
        supabase.auth.getSession(),
        supabase
          .from(table)
          .select("reviewer_id, review_text, rating, created_at")
          .eq(targetColumn, targetId)
          .order("created_at", { ascending: false }),
      ]);

      if (authResult.error) throw authResult.error;
      if (reviewResult.error) throw reviewResult.error;

      const user = authResult.data.session?.user;
      setReviewerId(user?.id || null);
      const rows = (reviewResult.data || []) as ReviewRow[];
      const reviewerIds = Array.from(
        new Set([...rows.map((review) => review.reviewer_id), ...(user ? [user.id] : [])])
      );
      const { data: profiles, error: profilesError } = reviewerIds.length
        ? await supabase.from("profiles").select("id, name").in("id", reviewerIds)
        : { data: [], error: null };

      if (profilesError) throw profilesError;

      const names = new Map(
        (profiles || []).map((profile) => [
          profile.id,
          profile.name || "Atelier Folk member",
        ])
      );
      setReviews(
        rows.map((review) => ({
          ...review,
          reviewer_name: names.get(review.reviewer_id) || "Atelier Folk member",
        }))
      );
      setReviewerName(user ? names.get(user.id) || "Atelier Folk member" : "");
    } catch (error) {
      console.error("Couldn't load reviews:", error);
      setLoadError("We couldn't load reviews right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [table, targetColumn, targetId]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  function resetForm() {
    setReviewText("");
    setReviewRating(5);
    setEditing(false);
    setActionError("");
  }

  function startEditing(review: Review) {
    setReviewText(review.review_text);
    setReviewRating(review.rating);
    setEditing(true);
    setActionError("");
  }

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError("");

    if (!reviewerId) {
      setActionError("Please sign in to leave a review.");
      return;
    }
    if (isOwner) {
      setActionError(`You can't review your own ${targetType}.`);
      return;
    }
    if (!editing && ownReview) {
      setActionError("You already reviewed this. You can edit your review below.");
      return;
    }

    const trimmedReview = reviewText.trim();
    if (!trimmedReview) {
      setActionError("Write a few words before submitting your review.");
      return;
    }

    setSubmitting(true);
    try {
      if (editing && ownReview) {
        const { data, error } = await supabase
          .from(table)
          .update({ review_text: trimmedReview, rating: reviewRating })
          .eq(targetColumn, targetId)
          .eq("reviewer_id", reviewerId)
          .select("reviewer_id");

        if (error) throw error;
        if (!data?.length) throw new Error("Your review could not be updated.");

        setReviews((current) =>
          current.map((review) =>
            review.reviewer_id === reviewerId
              ? { ...review, review_text: trimmedReview, rating: reviewRating }
              : review
          )
        );
        resetForm();
        return;
      }

      const target = targetType === "profile" ? { seller_id: targetId } : { dress_id: targetId };
      const { data, error } = await supabase
        .from(table)
        .insert({
          ...target,
          reviewer_id: reviewerId,
          review_text: trimmedReview,
          rating: reviewRating,
        })
        .select("reviewer_id, review_text, rating, created_at")
        .single();

      if (error) {
        if (error.code === "23505") {
          setActionError("You already reviewed this. You can edit your review below.");
          return;
        }
        throw error;
      }
      if (!data) throw new Error("Your review could not be submitted.");

      setReviews((current) => [
        {
          ...(data as ReviewRow),
          reviewer_name: reviewerName || "Atelier Folk member",
        },
        ...current,
      ]);
      resetForm();
    } catch (error) {
      console.error("Couldn't save review:", error);
      setActionError(
        error instanceof Error ? error.message : "Your review couldn't be saved. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteReview() {
    if (
      !reviewerId ||
      !ownReview ||
      !window.confirm("Are you sure you want to delete your review?")
    ) {
      return;
    }

    setActionError("");
    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from(table)
        .delete()
        .eq(targetColumn, targetId)
        .eq("reviewer_id", reviewerId)
        .select("reviewer_id");

      if (error) throw error;
      if (!data?.length) throw new Error("Your review could not be deleted.");

      setReviews((current) =>
        current.filter((review) => review.reviewer_id !== reviewerId)
      );
      resetForm();
    } catch (error) {
      console.error("Couldn't delete review:", error);
      setActionError(
        error instanceof Error ? error.message : "Your review couldn't be deleted. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={className} aria-labelledby="review-section-title">
      <div className="flex items-center gap-4">
        <div className="h-px flex-1 bg-[#ddd7cf]" />
        <span className="text-xs uppercase tracking-[0.35em] text-[#90867b]">
          Community notes
        </span>
        <div className="h-px flex-1 bg-[#ddd7cf]" />
      </div>

      <div className="mt-6 grid gap-5 sm:mt-8 sm:gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[1.5rem] bg-white p-5 shadow-sm sm:rounded-[2rem] sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Reviews
          </p>
          <h2 id="review-section-title" className="mt-2 text-3xl font-semibold text-[#2f312d]">
            {title}
          </h2>
          <p className="mt-3 leading-7 text-[#6c736a]">{description}</p>

          {actionError && (
            <p role="alert" className="mt-4 text-sm text-[#9a534d]">
              {actionError}
            </p>
          )}

          {loading ? (
            <p role="status" className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm text-[#6c736a]">
              Loading reviews...
            </p>
          ) : isOwner ? (
            <p className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
              Reviews from the community will appear here.
            </p>
          ) : loadError ? (
            <p role="alert" className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
              Reviews are temporarily unavailable.
            </p>
          ) : ownReview && !editing ? (
            <p className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
              You've already shared a review. You can update or remove it using
              the controls on your review.
            </p>
          ) : reviewerId ? (
            <form onSubmit={saveReview} className="mt-6">
              <label className="block text-sm font-medium text-[#3d453c]">
                Your rating
              </label>
              <div className="mt-2 flex gap-1" role="group" aria-label="Choose a rating">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => setReviewRating(rating)}
                    aria-label={`${rating} star${rating === 1 ? "" : "s"}`}
                    aria-pressed={rating === reviewRating}
                    className="rounded-full p-1 transition hover:scale-110"
                  >
                    <Star
                      size={23}
                      className={
                        rating <= reviewRating
                          ? "fill-[#c49a62] text-[#c49a62]"
                          : "text-[#d6d2c9]"
                      }
                    />
                  </button>
                ))}
              </div>

              <label
                htmlFor={`review-${targetType}-${targetId}`}
                className="mt-5 block text-sm font-medium text-[#3d453c]"
              >
                Your review
              </label>
              <textarea
                id={`review-${targetType}-${targetId}`}
                required
                maxLength={1000}
                rows={4}
                value={reviewText}
                onChange={(event) => setReviewText(event.target.value)}
                placeholder={
                  targetType === "dress"
                    ? "What did you think of the fit, fabric, and finish?"
                    : "What did you enjoy about this creator?"
                }
                className="mt-2 w-full resize-y rounded-2xl border border-[#dfe3da] bg-[#f8f7f3] px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
              />

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (editing ? "Saving..." : "Submitting...") : editing ? "Save changes" : "Share review"}
                </button>
                {editing && (
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={submitting}
                    className="rounded-full border border-[#dfe3da] px-6 py-3 text-sm font-medium text-[#596356] transition hover:bg-[#f8f7f3] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <p className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
              <Link
                href="/login"
                className="font-medium text-[#2f3b31] underline decoration-[#c4cbbf] underline-offset-4"
              >
                Sign in
              </Link>{" "}
              to share a review.
            </p>
          )}
        </div>

        <div className="space-y-4">
          {loading ? (
            <div role="status" className="rounded-[1.5rem] bg-white p-7 text-center text-sm text-[#6c736a] sm:rounded-[2rem] sm:p-10">
              Loading reviews...
            </div>
          ) : loadError && reviews.length === 0 ? (
            <div role="alert" className="rounded-[1.5rem] border border-[#d8d2c8] bg-white/60 p-7 text-center text-sm text-[#6c736a] sm:rounded-[2rem] sm:p-10">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadReviews()}
                className="mt-3 font-medium underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-[1.5rem] border border-dashed border-[#d8d2c8] bg-white/60 p-7 text-center text-[#6c736a] sm:rounded-[2rem] sm:p-10">
              No reviews yet. Be the first to share a kind note.
            </div>
          ) : (
            reviews.map((review) => (
              <article
                key={`${review.reviewer_id}-${review.created_at}`}
                className="rounded-[1.5rem] bg-white p-5 shadow-sm sm:rounded-[2rem] sm:p-7"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-medium text-[#2f312d]">
                      {review.reviewer_name}
                    </h3>
                    <time
                      dateTime={review.created_at}
                      className="mt-1 block text-xs text-[#8b9088]"
                    >
                      {new Date(review.created_at).toLocaleDateString()}
                    </time>
                  </div>
                  <div className="flex gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        size={16}
                        className={
                          star <= review.rating
                            ? "fill-[#c49a62] text-[#c49a62]"
                            : "text-[#d6d2c9]"
                        }
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap leading-7 text-[#5c645a]">
                  {review.review_text}
                </p>
                {reviewerId === review.reviewer_id && (
                  <div className="mt-5 flex gap-2 border-t border-black/5 pt-4">
                    <button
                      type="button"
                      onClick={() => startEditing(review)}
                      disabled={submitting}
                      className="rounded-full border border-[#dfe3da] px-4 py-2 text-sm font-medium text-[#596356] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#f8f7f3] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Edit review
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteReview()}
                      disabled={submitting}
                      className="rounded-full border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-600 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Delete review
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
