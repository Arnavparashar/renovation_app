import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Create your account',
  description: 'Create a HomeServe account to track your renovation and home maintenance.',
}

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children
}
