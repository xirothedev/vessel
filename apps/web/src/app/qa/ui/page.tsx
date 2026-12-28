import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Rendered-page QA fixture for shared tokens and primitives. The check runs on
 * each request, so builds never freeze the answer. The gallery loads only when
 * `VESSEL_UI_QA=1` is set at runtime; any other value returns not-found.
 */
async function QaGate() {
  await connection();
  if (process.env.VESSEL_UI_QA !== "1") notFound();
  const { UiGallery } = await import("@vessel/ui/qa/ui-gallery");
  return <UiGallery />;
}

export default function UiQaPage() {
  return (
    <Suspense fallback={null}>
      <QaGate />
    </Suspense>
  );
}
