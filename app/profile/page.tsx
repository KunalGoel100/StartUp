"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MapPin, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import SiteHeader from "@/components/SiteHeader";
import DressCard from "@/components/DressCard";

type Profile = {
  name?: string;
  city?: string;
  email?: string;
  bio?: string;
  profile_image?: string;
};

type Dress = {
  id: string;
  title: string;
  description?: string | null;
  price: number;
  category?: string;
  dress_images?: {
    image_url: string;
    is_cover?: boolean | null;
    display_order?: number | null;
    fit_mode?: "cover" | "contain" | null;
  }[];
};

type Review = {
  reviewer_id: string;
  reviewer_name: string;
  review_text: string;
  rating: number;
  created_at: string;
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [dressCount, setDressCount] = useState(0);
  const [dresses, setDresses] = useState<Dress[]>([]);
  const [creatorId, setCreatorId] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reviewerId, setReviewerId] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [editingReview, setEditingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser();
    const profileId =
      new URLSearchParams(window.location.search).get("id") || user?.id;

    setReviewerId(user?.id || null);
    setIsAdmin(user?.app_metadata?.role === "admin");

    if (!profileId) {
      setLoading(false);
      return;
    }

    setCreatorId(profileId);
    setIsOwner(user?.id === profileId);

    const [profileResult, countResult, dressResult, reviewResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", profileId).single(),
      supabase.from("dresses").select("*", { count: "exact", head: true }).eq("seller_id", profileId),
      supabase
        .from("dresses")
        .select("*, dress_images(image_url, is_cover, display_order, fit_mode)")
        .eq("seller_id", profileId)
        .order("created_at", { ascending: false }),
      supabase
        .from("reviews")
        .select("reviewer_id, review_text, rating, created_at")
        .eq("seller_id", profileId)
        .order("created_at", { ascending: false }),
    ]);

    setProfile(profileResult.data);
    setDressCount(countResult.count || 0);
    setDresses(dressResult.data || []);

    if (reviewResult.error) {
      setReviewError("We couldn't load reviews right now. Please try again later.");
    } else {
      const loadedReviews = reviewResult.data || [];
      const reviewerIds = Array.from(
        new Set(loadedReviews.map((review) => review.reviewer_id).filter(Boolean))
      );
      const { data: reviewerProfiles, error: reviewerProfilesError } = reviewerIds.length
        ? await supabase.from("profiles").select("id, name").in("id", reviewerIds)
        : { data: [], error: null };

      if (reviewerProfilesError) {
        setReviewError("We couldn't load review authors right now. Please try again later.");
      } else {
        const names = new Map(
          (reviewerProfiles || []).map((reviewerProfile) => [
            reviewerProfile.id,
            reviewerProfile.name || "Atelier Folk member",
          ])
        );
        setReviews(
          loadedReviews.map((review) => ({
            ...review,
            reviewer_name: names.get(review.reviewer_id) || "Atelier Folk member",
          }))
        );
      }
    }

    if (user) {
      const { data: reviewerProfile } = await supabase
        .from("profiles")
        .select("name")
        .eq("id", user.id)
        .maybeSingle();
      setReviewerName(reviewerProfile?.name || "Atelier Folk member");
    }

    setLoading(false);
  }

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewError("");

    if (!reviewerId) {
      setReviewError("Please sign in to leave a review.");
      return;
    }
    if (reviewerId === creatorId) {
      setReviewError("You can't review your own creator profile.");
      return;
    }
    if (reviews.some((review) => review.reviewer_id === reviewerId)) {
      setReviewError("You already reviewed this creator. You can edit your review below.");
      return;
    }

    const trimmedReview = reviewText.trim();
    if (!trimmedReview) {
      setReviewError("Write a few words before submitting your review.");
      return;
    }

    setReviewSubmitting(true);
    const { error } = await supabase.from("reviews").insert({
      seller_id: creatorId,
      reviewer_id: reviewerId,
      review_text: trimmedReview,
      rating: reviewRating,
    });

    if (error) {
      setReviewError(error.message);
      setReviewSubmitting(false);
      return;
    }

    setReviews((current) => [
      {
        reviewer_id: reviewerId,
        reviewer_name: reviewerName || "Atelier Folk member",
        review_text: trimmedReview,
        rating: reviewRating,
        created_at: new Date().toISOString(),
      },
      ...current,
    ]);
    setReviewText("");
    setReviewRating(5);
    setReviewSubmitting(false);
  }

  function startEditingReview(review: Review) {
    setReviewText(review.review_text);
    setReviewRating(review.rating);
    setReviewError("");
    setEditingReview(true);
  }

  function cancelEditingReview() {
    setReviewText("");
    setReviewRating(5);
    setReviewError("");
    setEditingReview(false);
  }

  async function updateReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewError("");

    if (!reviewerId) {
      setReviewError("Please sign in to update your review.");
      return;
    }

    const trimmedReview = reviewText.trim();
    if (!trimmedReview) {
      setReviewError("Write a few words before saving your review.");
      return;
    }

    setReviewSubmitting(true);
    const { data, error } = await supabase
      .from("reviews")
      .update({ review_text: trimmedReview, rating: reviewRating })
      .eq("seller_id", creatorId)
      .eq("reviewer_id", reviewerId)
      .select("reviewer_id");

    if (error || !data?.length) {
      setReviewError(error?.message || "Your review could not be updated.");
      setReviewSubmitting(false);
      return;
    }

    setReviews((current) =>
      current.map((review) =>
        review.reviewer_id === reviewerId
          ? {
              ...review,
              review_text: trimmedReview,
              rating: reviewRating,
              created_at: new Date().toISOString(),
            }
          : review
      )
    );
    setEditingReview(false);
    setReviewText("");
    setReviewRating(5);
    setReviewSubmitting(false);
  }

  async function deleteReview() {
    if (!reviewerId || !window.confirm("Are you sure you want to delete your review?")) {
      return;
    }

    setReviewError("");
    setReviewSubmitting(true);
    const { data, error } = await supabase
      .from("reviews")
      .delete()
      .eq("seller_id", creatorId)
      .eq("reviewer_id", reviewerId)
      .select("reviewer_id");

    if (error || !data?.length) {
      setReviewError(error?.message || "Your review could not be deleted.");
      setReviewSubmitting(false);
      return;
    }

    setReviews((current) =>
      current.filter((review) => review.reviewer_id !== reviewerId)
    );
    cancelEditingReview();
    setReviewSubmitting(false);
  }

  async function deleteDress(dressId: string) {
    if (!window.confirm("Are you sure you want to delete this dress?")) return;

    await supabase.from("dress_images").delete().eq("dress_id", dressId);
    const { error } = await supabase
      .from("dresses")
      .delete()
      .eq("id", dressId);

    if (error) {
      alert(error.message);
      return;
    }

    setDresses((current) => current.filter((dress) => dress.id !== dressId));
    setDressCount((current) => Math.max(0, current - 1));
    alert("Dress deleted successfully");
  }
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    window.location.href = "/";
  }

  const ownReview = reviewerId
    ? reviews.find((review) => review.reviewer_id === reviewerId)
    : undefined;

  if (loading) {
    return (
      <>
        <SiteHeader />
        <div className="p-10 text-center">Loading profile...</div>
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f8f7f3]">
        <div className="mx-auto max-w-7xl px-4 py-7 sm:px-5 sm:py-12">
          <section className="relative isolate overflow-hidden rounded-[2rem] border border-[#e3e5dc] bg-[#e9ece5] shadow-[0_24px_70px_rgba(42,49,39,0.08)]">
            <div className="pointer-events-none absolute -right-24 -top-32 -z-10 h-96 w-96 rounded-full bg-white/60 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-40 left-1/4 -z-10 h-80 w-80 rounded-full bg-[#d8cbbd]/35 blur-3xl" />

            <div className="grid gap-6 p-5 sm:gap-8 sm:p-9 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-center lg:gap-12 lg:p-12">
              <div className="order-2 min-w-0 lg:order-1">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#788171]">
                    Atelier Folk <span className="px-1 text-[#b2aa9e]">/</span> Creator
                  </p>
                  {isOwner && (
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/orders"
                        className="inline-flex items-center justify-center rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98]"
                      >
                        My Orders
                      </Link>
                      {dressCount > 0 && (
                        <Link
                          href="/seller-orders"
                          className="inline-flex items-center justify-center rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98]"
                        >
                          Seller Orders
                        </Link>
                      )}
                      <Link
                        href="/profile/edit"
                        className="inline-flex items-center justify-center rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98]"
                      >
                        Edit profile
                      </Link>
                      <Link
                        href="/seller-verification"
                        className="inline-flex items-center justify-center rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98]"
                      >
                        Seller verification
                      </Link>
                      {isAdmin && (
                        <Link
                          href="/admin/approvals"
                          className="inline-flex items-center justify-center rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98]"
                        >
                          Admin approvals
                        </Link>
                      )}
                      <button
                        onClick={logout}
                        className="inline-flex items-center justify-center rounded-full border border-[#a76159]/20 bg-white/50 px-4 py-2 text-sm font-medium text-[#9a534d] backdrop-blur transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#9a534d]/10 active:scale-[0.98]"
                      >
                        Log out
                      </button>
                    </div>
                  )}
                </div>

                <h1 className="mt-6 break-words font-serif text-4xl font-medium leading-[1.05] tracking-[-0.045em] text-[#2f312d] sm:mt-7 sm:text-6xl">
                  {profile?.name || "Unnamed Creator"}
                </h1>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#667061]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={15} strokeWidth={1.8} />
                    {profile?.city || "Location not specified"}
                  </span>
                  {isOwner && profile?.email && (
                    <span className="break-all text-[#858b80]">{profile.email}</span>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  <span className="rounded-full border border-white/70 bg-white/55 px-4 py-2 text-sm text-[#4f5c4d] shadow-sm shadow-[#52604e]/5">
                    {dressCount} {dressCount === 1 ? "Dress" : "Dresses"}
                  </span>
                  <span className="rounded-full border border-white/70 bg-white/55 px-4 py-2 text-sm text-[#4f5c4d] shadow-sm shadow-[#52604e]/5">
                    Independent creator
                  </span>
                </div>

                <div className="mt-9 max-w-2xl border-t border-[#788171]/20 pt-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#788171]">
                    {isOwner ? "My story" : "A little about"}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-[#596356]">
                    {profile?.bio ||
                      "Tell buyers about yourself, your inspiration, and the story behind your creations."}
                  </p>
                </div>
              </div>

              <div className="relative order-1 mx-auto w-full max-w-[13rem] sm:max-w-[15rem] lg:order-2 lg:max-w-none">
                <div className="absolute -inset-2 rotate-3 rounded-[2rem] bg-white/55 shadow-sm" />
                <img
                  src={profile?.profile_image || "https://placehold.co/600x800?text=Creator"}
                  alt={profile?.name || "Creator profile"}
                  className="relative h-56 w-full rounded-[1.65rem] border border-white/80 bg-[#f4f1eb] object-cover shadow-[0_18px_45px_rgba(47,49,45,0.16)] sm:h-80 lg:h-[25rem]"
                />
                <span className="absolute bottom-4 left-4 rounded-full border border-white/70 bg-white/75 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-[#596356] shadow-sm backdrop-blur">
                  Made with intention
                </span>
              </div>
            </div>
          </section>

          <section className="mt-12 sm:mt-16">
            <div className="flex items-center gap-4">
              <div className="h-px flex-1 bg-[#ddd7cf]" />
              <span className="text-xs uppercase tracking-[0.35em] text-[#90867b]">
                Collection
              </span>
              <div className="h-px flex-1 bg-[#ddd7cf]" />
            </div>

            <h2 className="mt-7 text-3xl font-semibold text-[#2f312d] sm:mt-8 sm:text-4xl">
              {isOwner ? "My Dresses" : "Dresses"}
            </h2>
            <p className="mt-2 text-[#6c736a]">
              {dressCount} handcrafted pieces shared on Atelier Folk
            </p>

            {dresses.length === 0 ? (
              <div className="mt-8 rounded-[2rem] bg-white p-12 text-center shadow-sm">
                No dresses uploaded yet.
              </div>
            ) : (
              <div className="mt-6 grid gap-5 md:mt-8 md:grid-cols-3 md:gap-2 lg:grid-cols-5">
                {dresses.map((dress) => (
                  <DressCard
                    key={dress.id}
                    dress={dress}
                    actions={
                      isOwner && (
                        <>
                          <Link
                            href={`/edit-dress/${dress.id}`}
                            className="inline-flex items-center justify-center rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white
                              transition-all duration-300 ease-out
                              hover:-translate-y-0.5 hover:scale-[1.02]
                              hover:shadow-lg hover:shadow-black/20
                              active:scale-[0.98]"
                          >
                            Edit
                          </Link>
                          <button
                            onClick={() => deleteDress(dress.id)}
                            className="inline-flex items-center justify-center rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-medium text-red-600
                              transition-all duration-300 ease-out
                              hover:-translate-y-0.5 hover:scale-[1.02]
                              hover:bg-red-100 hover:shadow-lg hover:shadow-red-100
                              active:scale-[0.98]"
                          >
                            Delete
                          </button>
                        </>
                      )
                    }
                  />
                ))}
              </div>
            )}
          </section>

          {dressCount > 0 && (
            <section className="mt-14 sm:mt-20">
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
                  <h2 className="mt-2 text-3xl font-semibold text-[#2f312d]">
                    Notes for {profile?.name || "this creator"}
                  </h2>
                  <p className="mt-3 leading-7 text-[#6c736a]">
                    Share your experience with this creator and their work.
                  </p>
                  {reviewError && (
                    <p role="alert" className="mt-4 text-sm text-[#9a534d]">
                      {reviewError}
                    </p>
                  )}

                  {isOwner ? (
                    <p className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
                      Reviews from the community will appear here.
                    </p>
                  ) : reviewerId ? ownReview && !editingReview ? (
                    <p className="mt-6 rounded-2xl bg-[#f8f7f3] p-4 text-sm leading-6 text-[#6c736a]">
                      You’ve already shared a review. You can update or remove
                      it using the controls on your review.
                    </p>
                  ) : (
                    <form
                      onSubmit={editingReview ? updateReview : submitReview}
                      className="mt-6"
                    >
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
                            aria-pressed={reviewRating === rating}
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
                        htmlFor="creator-review"
                        className="mt-5 block text-sm font-medium text-[#3d453c]"
                      >
                        Your review
                      </label>
                      <textarea
                        id="creator-review"
                        required
                        maxLength={1000}
                        rows={4}
                        value={reviewText}
                        onChange={(event) => setReviewText(event.target.value)}
                        placeholder="What did you enjoy about this creator?"
                        className="mt-2 w-full resize-y rounded-2xl border border-[#dfe3da] bg-[#f8f7f3] px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
                      />

                      <div className="mt-4 flex flex-wrap gap-3">
                        <button
                          type="submit"
                          disabled={reviewSubmitting}
                          className="rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {reviewSubmitting
                            ? editingReview
                              ? "Saving..."
                              : "Submitting..."
                            : editingReview
                              ? "Save changes"
                              : "Share review"}
                        </button>
                        {editingReview && (
                          <button
                            type="button"
                            onClick={cancelEditingReview}
                            disabled={reviewSubmitting}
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
                  {reviews.length === 0 ? (
                    <div className="rounded-[1.5rem] border border-dashed border-[#d8d2c8] bg-white/60 p-7 text-center text-[#6c736a] sm:rounded-[2rem] sm:p-10">
                      No reviews yet. Be the first to share a kind note.
                    </div>
                  ) : (
                    reviews.map((review, index) => (
                      <article
                        key={`${review.reviewer_id}-${review.created_at}-${index}`}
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
                          <div
                            className="flex gap-0.5"
                            aria-label={`${review.rating} out of 5 stars`}
                          >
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
                              onClick={() => startEditingReview(review)}
                              disabled={reviewSubmitting}
                              className="rounded-full border border-[#dfe3da] px-4 py-2 text-sm font-medium text-[#596356] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#f8f7f3] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Edit review
                            </button>
                            <button
                              type="button"
                              onClick={deleteReview}
                              disabled={reviewSubmitting}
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
          )}
        </div>
      </main>
    </>
  );
}