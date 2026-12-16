'use client';

import { Badge, type BadgeVariant } from './ui/Badge';

export default function StatusBadge({ status }: { status: string }) {
  const normalized = (status || 'UNKNOWN').toUpperCase();
  let variant: BadgeVariant = 'info';

  if (['SUBMITTED', 'CONFIRMED', 'ACTIVE', 'VERIFIED', 'CONNECTED', 'OFFER'].includes(normalized)) {
    variant = 'success';
  } else if (
    ['OTP_REQUIRED', 'CAPTCHA_REQUIRED', 'REVIEW_REQUIRED', 'UNKNOWN_QUESTION', 'LOGIN_REQUIRED', 'DEGRADED', 'PENDING', 'SCREENING'].includes(
      normalized
    )
  ) {
    variant = 'warning';
  } else if (['ERROR', 'BLOCKED', 'UNAVAILABLE', 'FAILED', 'REJECTED'].includes(normalized)) {
    variant = 'danger';
  } else if (['INTERVIEW', 'READY_TO_SUBMIT', 'APPLICATION_STARTED'].includes(normalized)) {
    variant = 'purple';
  } else if (['CANCELLED', 'PAUSED', 'DISCONNECTED', 'UNSUPPORTED'].includes(normalized)) {
    variant = 'neutral';
  }

  return (
    <Badge variant={variant} dot>
      {normalized.replace(/_/g, ' ')}
    </Badge>
  );
}
