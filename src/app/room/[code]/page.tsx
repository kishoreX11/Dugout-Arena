import type { Metadata } from 'next'
import { RoomClient } from '@/components/room/room-client'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ code: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params
  return {
    title: `Room ${code.toUpperCase()}`,
    description: `Cricket auction room ${code.toUpperCase()} on Dugout Arena — live bidding, squads and purses.`,
  }
}

export default async function RoomPage({ params }: PageProps) {
  const { code } = await params
  // The room existence check happens over the socket handshake (room:hello);
  // a clean not-found screen is rendered client-side from the engine's answer.
  return <RoomClient code={code.toUpperCase()} />
}
