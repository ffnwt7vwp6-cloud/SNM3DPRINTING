import { useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError, imgUrl } from "../lib/api";
import { Stars } from "./Stars";

export const ReviewForm = ({ productId, onDone }) => {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState([]);
  const [busy, setBusy] = useState(false);
  const ref = useRef();

  const upload = async (files) => {
    setBusy(true);
    try {
      for (const f of files.slice(0, 4 - images.length)) {
        const fd = new FormData();
        fd.append("file", f);
        const { data } = await api.post("/uploads/review", fd);
        setImages((prev) => [...prev, data.url]);
      }
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
      ref.current.value = "";
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return toast.error("Pick a star rating");
    setBusy(true);
    try {
      await api.post(`/products/${productId}/reviews`, { rating, comment, images });
      toast.success("Thanks for your review!");
      onDone();
    } catch (err) {
      toast.error(formatApiError(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-[#00F0FF]/20 bg-[#10131B] p-6" data-testid="review-form">
      <p className="font-display text-lg font-bold">Rate your print</p>
      <div className="mt-3"><Stars value={rating} onPick={setRating} size="h-7 w-7" testid="review-star" /></div>
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} placeholder="How did it turn out?"
        className="mt-4 w-full rounded-xl border border-white/10 bg-white/[0.03] p-4 outline-none focus:border-[#00F0FF]/60" data-testid="review-comment-input" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {images.map((src, i) => (
          <div key={src} className="relative h-16 w-16 overflow-hidden rounded-lg">
            <img src={imgUrl(src)} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/70" data-testid={`review-remove-image-${i}`}><X className="h-3 w-3" /></button>
          </div>
        ))}
        {images.length < 4 && (
          <button type="button" onClick={() => ref.current.click()} className="btn-ghost !h-10 !px-4 text-xs" data-testid="review-add-photo-button">
            <Camera className="h-4 w-4" /> Add photos of your print
          </button>
        )}
        <input ref={ref} type="file" hidden multiple accept="image/png,image/jpeg,image/webp" onChange={(e) => upload([...e.target.files])} data-testid="review-image-file-input" />
        <button disabled={busy} className="btn-primary ml-auto !h-10" data-testid="review-submit-button">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Post review</button>
      </div>
    </form>
  );
};
