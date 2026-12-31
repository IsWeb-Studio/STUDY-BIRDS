import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "../../hooks/useLanguage";
import type { PaginationMeta } from "../../types";

export const Pager = ({ pagination, loading, onPage }: { pagination: PaginationMeta; loading: boolean; onPage: (page: number) => void }) => {
  const { language } = useLanguage(), ar = language === "ar";
  if (pagination.totalPages <= 1) return null;
  return (
    <nav aria-label={ar ? "الصفحات" : "Pages"} className="mt-10 flex flex-wrap items-center justify-center gap-4">
      <button type="button" disabled={loading || !pagination.hasPreviousPage} onClick={() => onPage(Math.max(1, pagination.page - 1))} className="button-quiet"><ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />{ar ? "السابق" : "Previous"}</button>
      <span className="text-lg">{ar ? `صفحة ${pagination.page} من ${pagination.totalPages}` : `Page ${pagination.page} of ${pagination.totalPages}`}</span>
      <button type="button" disabled={loading || !pagination.hasNextPage} onClick={() => onPage(pagination.page + 1)} className="button-quiet">{ar ? "التالي" : "Next"}<ChevronRight className="h-5 w-5 rtl:-scale-x-100" /></button>
    </nav>
  );
};
