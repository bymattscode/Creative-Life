import { Suspense } from "react";
import type { Metadata } from "next";
import { InviteAcceptView } from "@/components/sharing/InviteAcceptView";

export const metadata: Metadata = {
  title: "Convite de colaboração",
  description:
    "Aceite o convite para colaborar em áreas compartilhadas no Creative Life.",
  robots: {
    index: false,
    follow: false,
  },
};

async function InviteTokenLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <InviteAcceptView token={token} />;
}

export default function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <InviteTokenLoader params={params} />
    </Suspense>
  );
}
