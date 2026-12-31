import { Star } from "lucide-react";
import type { Testimonial } from "../../types";
import { getApiAssetUrl } from "../../lib/api";
import { getStudentPhoto } from "../../utils/marketingVisuals";

export const TestimonialCard = ({ testimonial }: { testimonial: Testimonial }) => {
  const rating = testimonial.rating || 5;
  return (
    <figure className="border-t-2 border-brand-900 pt-5">
      <figcaption className="flex items-center gap-4">
        <img src={testimonial.avatar ? getApiAssetUrl(testimonial.avatar) : getStudentPhoto(testimonial.studentName)} alt="" loading="lazy" className="h-14 w-14 rounded-full object-cover" />
        <span>
          <span className="block text-lg font-bold">{testimonial.studentName}</span>
          {testimonial.destination ? <span className="block text-base text-slate-600">{testimonial.destination}</span> : null}
        </span>
      </figcaption>
      <div className="mt-4 flex gap-1 text-accent-700" role="img" aria-label={`${rating} / 5`}>
        {Array.from({ length: 5 }).map((_, index) => <Star key={index} size={17} fill="currentColor" className={index < rating ? "" : "opacity-25"} />)}
      </div>
      <blockquote className="mt-3 text-lg leading-9 text-slate-700">{testimonial.quote}</blockquote>
    </figure>
  );
};
