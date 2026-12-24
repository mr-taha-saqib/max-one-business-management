import type { MetadataRoute } from 'next';
import { BASE_PATH } from '@/lib/config';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${BASE_PATH}/`, name: 'Holdwise', short_name: 'Holdwise',
    description: 'Projects, money, people and documents for every company in the group.',
    start_url: `${BASE_PATH}/`, scope: `${BASE_PATH}/`, display: 'standalone', background_color: '#0e2a22', theme_color: '#0e2a22',
    categories: ['business', 'productivity'],
    icons: [
      { src: `${BASE_PATH}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${BASE_PATH}/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${BASE_PATH}/icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Projects', url: `${BASE_PATH}/projects` }, { name: 'Tasks', url: `${BASE_PATH}/tasks` }, { name: 'Finance', url: `${BASE_PATH}/finance` },
    ],
  };
}
