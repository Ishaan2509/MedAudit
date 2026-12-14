# Search and AI answers (SEO, AEO, GEO, AIO, SXO)

## In the code
| Area | Where |
|---|---|
| Titles, descriptions, canonical and social tags | `src/lib/seo.ts` (`pageMetadata`) |
| Structured data (schema.org) | `JsonLd` on the home, about, guide, blog and article pages |
| Question-and-answer content | `src/components/landing/faqs.ts`, `/guides/check-hospital-bill` |
| Crawler rules, sitemap, AI summary | `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/llms.txt/route.ts` |
| Signed-in and placeholder pages | `noindex` in their layouts and pages |

## Outside the code (needed for any of this to show results)
1. The public address is `https://www.medaudit.cv` (the default in `src/components/landing/site.ts`; `NEXT_PUBLIC_SITE_URL` overrides it). `medaudit.cv` redirects to it.
2. Verify the site in Google Search Console and Bing Webmaster Tools (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`), then submit `/sitemap.xml`.
3. Publish blog articles that each answer one real question; name a qualified reviewer where you can.
4. Publish real contact details and Terms, then remove their `noindex` and add them to the sitemap.
5. Have the guide's legal statements checked, and update its date when they change (`src/lib/guide.ts`).
6. Test pages with Google's Rich Results Test and PageSpeed Insights after each release.

`llms.txt` is a proposed convention; no major search engine says it uses it. Google shows FAQ rich results for very few sites,
so treat the FAQ data as help for machine reading rather than a promised search feature.
