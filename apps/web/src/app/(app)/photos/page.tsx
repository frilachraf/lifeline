import { PhotosScreen } from "@lifeline/features";
import type { Metadata } from "next";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Photo archive" };

export default async function PhotosPage() {
  return <PhotosScreen memories={await (await getRepository()).list()} />;
}
