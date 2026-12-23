import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'Holdwise', short_name: 'Holdwise',
    description: 'Projects, money, people and documents for every company in the group.',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#0e2a22', theme_color: '#0e2a22',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Projects', url: '/projects' }, { name: 'Tasks', url: '/tasks' }, { name: 'Finance', url: '/finance' },
    ],
  };
}
