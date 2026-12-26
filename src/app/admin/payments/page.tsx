'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminPaymentsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin?tab=payment_applications');
  }, [router]);

  return null;
}
