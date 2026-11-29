'use client';

import { AuthGate } from './components/AuthGate';
import { AccessGate } from './components/AccessGate';

export default function Home() {
  return (
    <AuthGate>
      <AccessGate />
    </AuthGate>
  );
}
