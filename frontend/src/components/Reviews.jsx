import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, imgUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Stars } from "./Stars";
import { ReviewForm } from "./ReviewForm";
import { Dialog, DialogContent } from "./ui/dialog";

export const Reviews = ({ productId, onChange }) => {
  const { user } = useAuth();
  const [data, setData] = useState({ reviews: [], can_review: false });
  const [zoom, setZoom] = useState(null);

  const load = useCallback(() => api.get(`/products/${productId}/reviews`).then(({ data }) => setData(data)), [productId]);
  useEffect(() => { load(); }, [load, user]);

  const refresh = () => { load(); onChange(); };
  const remove = async (id) => {
    try {
      await api.delete(`/admin/reviews/${id}`);
      toast.success("Review removed");
      refresh();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  return (
    <section id="reviews" className="mt-28 scroll-mt-24" data-testid="reviews-section">
      <p className="eyebrow text-[#FFB800]">From the community</p>
      <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">Reviews & prints</h2>
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {data.reviews.length === 0 && <p className="text-white/50" data-testid="no-reviews">No reviews yet.</p>}
          {data.reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-6" data-testid={`review-${r.id}`}>
              <div className="flex items-center gap-3">
                <Stars value={r.rating} />
                <span className="font-display font-bold">{r.name}</span>
                <span className="font-mono text-xs text-white/40">{new Date(r.created_at).toLocaleDateString()}</span>
                {user?.role === "admin" && (
                  <button onClick={() => remove(r.id)} className="icon-btn ml-auto !h-8 !w-8 hover:!text-[#FF3366]" aria-label="Delete review" data-testid={`delete-review-${r.id}`}><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
              {r.comment && <p className="mt-3 leading-relaxed text-white/70">{r.comment}</p>}
              {r.images?.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {r.images.map((src) => (
                    <button key={src} onClick={() => setZoom(src)} className="h-20 w-20 overflow-hidden rounded-lg" data-testid="review-image">
                      <img src={imgUrl(src)} alt="Customer print" className="h-full w-full object-cover transition-transform hover:scale-105" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="lg:col-span-5">
          {data.can_review ? <ReviewForm productId={productId} onDone={refresh} /> : (
            <p className="rounded-2xl border border-white/[0.06] p-6 text-sm text-white/50" data-testid="review-eligibility-note">
              {data.reviewed ? "Thanks - you've reviewed this print." : user ? "Reviews can be left by customers who have bought this print." : "Bought this print? Sign in to leave a review."}
            </p>
          )}
        </div>
      </div>
      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="border-white/10 bg-[#0B0D13] p-2 sm:max-w-2xl">
          {zoom && <img src={imgUrl(zoom)} alt="Customer print" className="w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </section>
  );
};
