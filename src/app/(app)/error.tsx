'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Button, Empty } from '@/components/ui/basics';
import { useI18n } from '@/lib/i18n';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => { console.error(error); }, [error]);
  return <div className="panel"><Empty icon={TriangleAlert} title={t('page_error')} text={t('page_error_text')} action={<Button variant="primary" onClick={reset}>{t('try_again')}</Button>} /></div>;
}
