import type { PageRoute } from '../components/TopBar';
import type { StatusCacheSnapshot } from '../types/status';

interface RouteSeoMeta {
  title: string;
  description: string;
  path: string;
  breadcrumbName: string;
}

export const ROUTE_SEO: Record<PageRoute, RouteSeoMeta> = {
  status: {
    title: 'Orvexa Status — Real-Time Service Availability',
    description:
      'Monitor real-time uptime, API response latency, and daily incident history across Orvexa platform services, gateways, and client portals.',
    path: '/',
    breadcrumbName: 'Live Status',
  },
  history: {
    title: 'Latency & Uptime History — Orvexa Status',
    description:
      'Inspect historical API latency percentiles, daily uptime calendar records, and service check logs for Orvexa platform services.',
    path: '/history',
    breadcrumbName: 'Latency History',
  },
  endpoints: {
    title: 'Monitored Endpoints — Orvexa System Status',
    description:
      'Explore verified service endpoints, HTTP readiness diagnostics, and live response health across the Orvexa platform infrastructure.',
    path: '/endpoints',
    breadcrumbName: 'Endpoints',
  },
};

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function syncRouteSeo(page: PageRoute, snapshot: StatusCacheSnapshot | null): void {
  const meta = ROUTE_SEO[page];
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${meta.path}`;
  const ogImageUrl = `${origin}/og-image.png`;

  document.title = meta.title;
  upsertCanonical(canonicalUrl);
  upsertMetaTag('name', 'description', meta.description);

  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', ogImageUrl);

  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);

  const breadcrumbs = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Orvexa Status',
      item: `${origin}/`,
    },
  ];
  if (page !== 'status') {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: meta.breadcrumbName,
      item: canonicalUrl,
    });
  }

  const structuredGraph: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: meta.title,
        description: meta.description,
        isPartOf: {
          '@id': `${origin}/#website`,
        },
        dateModified: snapshot?.lastCheckedAt || undefined,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs,
      },
    ],
  };

  let script = document.getElementById('orvexa-route-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'orvexa-route-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(structuredGraph);
}
