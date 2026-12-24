import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

/** An internal tool has nothing to offer search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
