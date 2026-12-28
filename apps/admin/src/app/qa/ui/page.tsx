import { notFound } from "next/navigation";
import { UiGallery } from "@vessel/ui/qa/ui-gallery";

/** Rendered-page QA fixture for shared tokens and primitives. Not served in production. */
export default function UiQaPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiGallery />;
}
