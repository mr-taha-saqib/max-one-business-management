import type { MetadataRoute } from 'next';

/** An internal tool has nothing to offer search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
