import type { ArticleContent } from "../../types";
import { renderRichTextLines } from "../../utils/richText";
import { localizedArticle } from "../../utils/localizedContent";
import { useContentTranslation } from "../../hooks/useContentTranslation";

interface ArticleContentSectionProps {
  article: ArticleContent;
  language: "ar" | "en";
}

export const ArticleContentSection = ({ article: rawArticle, language }: ArticleContentSectionProps) => {
  const tr = useContentTranslation(language);
  const article = localizedArticle(language, rawArticle, tr);
  const headings = (article.articleHeadings || []).filter(Boolean);
  const bodies = article.articleBodies || [];

  if (!article.articleTitle && !headings.length && !bodies.filter(Boolean).length) {
    return null;
  }

  return (
    <section>
      {article.articleTitle ? (
        <h2 style={{ color: article.articleTitleColor || "#0f172a" }}>
          {article.articleTitle}
        </h2>
      ) : null}
      {headings.length ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {headings.map((heading, index) => (
            <div key={`${heading}-${index}`} className="border-t border-slate-300 pt-4">
              <p className="text-lg font-bold leading-8" style={{ color: article.articleHeadingColor || "#0f172a" }}>
                {heading}
              </p>
              {bodies[index] ? (
                <div className="mt-2 space-y-3 leading-8" style={{ color: article.articleBodyColor || "#475569" }}>
                  {renderRichTextLines(bodies[index])}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};
